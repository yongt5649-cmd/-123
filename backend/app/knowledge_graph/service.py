"""只发布人工核验边；仅requires_before约束DAG，related双向浏览。"""
from pathlib import Path

from app.core.errors import AppError
from app.db.database import Database
from app.rag.files import atomic_json, canonical, digest, publish_lock
from app.rag.sources import source_text
from app.schemas.knowledge import GraphRelease, GraphResponse, SourceManifest


def prerequisite_graph(nodes, edges):
    import networkx as nx
    graph = nx.DiGraph()
    graph.add_nodes_from(nodes)
    graph.add_edges_from((e['src'], e['dst']) for e in edges if e['kind'] == 'requires_before')
    if not nx.is_directed_acyclic_graph(graph):
        cycle = nx.find_cycle(graph)
        names = '→'.join([edge[0] for edge in cycle] + [cycle[0][0]])
        raise AppError(422, 'PREREQUISITE_CYCLE', f'先修关系存在环：{names}。')
    return graph


class GraphService:
    def __init__(self, database: Database):
        self.database = database

    def publish(self, release: GraphRelease, sources: list[SourceManifest], root: Path, audit_dir: Path):
        source_map = {source.id: source for source in sources}
        if len(source_map) != len(sources):
            raise AppError(422, 'DUPLICATE_SOURCE', '来源ID重复。')
        for source in sources:
            source_text(source, root)
        seen = set()
        for edge in release.edges:
            key = (edge.src, edge.dst, edge.kind)
            source = source_map.get(edge.source_id)
            if edge.review is None or source is None or source.sha256 != edge.source_sha256:
                raise AppError(422, 'EDGE_REVIEW_REQUIRED', '每条正式边必须有人工审核及可核对的来源。')
            if key in seen or edge.src == edge.dst:
                raise AppError(422, 'INVALID_EDGE', '关系重复或自环。')
            seen.add(key)
        version = digest(canonical(release.model_dump()))
        with publish_lock(audit_dir):
            with self.database.transaction(write=True) as db:
                nodes = {r['id'] for r in db.execute('SELECT id FROM concept')}
                if any(e.src not in nodes or e.dst not in nodes for e in release.edges):
                    raise AppError(422, 'CONCEPT_NOT_FOUND', '关系含未知知识点。')
                prerequisite_graph(nodes, [e.model_dump() for e in release.edges])
                current = {(r['src'], r['dst'], r['kind']) for r in db.execute('SELECT * FROM edge')}
                # 审核档案先保存；回滚最多留下未引用审计文件，不改当前图。
                atomic_json(audit_dir / f'{version}.json', {'release': release.model_dump(),
                    'sources': [s.model_dump() for s in sources]})
                if current != seen:
                    db.execute('DELETE FROM edge')
                    db.executemany('INSERT INTO edge(src,dst,kind) VALUES(?,?,?)', sorted(seen))
                    db.execute('UPDATE profile SET rev=rev+1 WHERE id=1')
        return {'version': version, 'edges': len(seen), 'changed': current != seen}

    def prerequisites(self, goal: str) -> list[str]:
        import networkx as nx
        with self.database.transaction() as db:
            nodes = {r['id'] for r in db.execute('SELECT id FROM concept')}
            if goal not in nodes:
                raise AppError(404, 'CONCEPT_NOT_FOUND', '目标知识点不存在。')
            graph = prerequisite_graph(nodes, db.execute('SELECT * FROM edge').fetchall())
            scope = nx.ancestors(graph, goal) | {goal}
            return list(nx.lexicographical_topological_sort(graph.subgraph(scope)))

    def path(self, start: str, goal: str) -> list[str]:
        import networkx as nx
        with self.database.transaction() as db:
            nodes = {r['id'] for r in db.execute('SELECT id FROM concept')}
            if start not in nodes or goal not in nodes:
                raise AppError(404, 'CONCEPT_NOT_FOUND', '知识点不存在。')
            graph = prerequisite_graph(nodes, db.execute('SELECT * FROM edge').fetchall())
            try:
                return nx.shortest_path(graph, start, goal)
            except nx.NetworkXNoPath:
                return []

    def get(self, active_ids: set[str] | None = None) -> GraphResponse:
        with self.database.transaction() as db:
            tags = {}
            for row in db.execute('SELECT * FROM tag ORDER BY chunk_id'):
                if active_ids and row['chunk_id'] in active_ids:
                    tags.setdefault(row['concept_id'], []).append(row['chunk_id'])
            nodes = [dict(row) | {'chunks': tags.get(row['id'], [])}
                     for row in db.execute('SELECT id,name,chapter FROM concept ORDER BY id')]
            edges = set()
            for row in db.execute('SELECT * FROM edge'):
                edges.add((row['src'], row['dst'], row['kind']))
                if row['kind'] == 'related':
                    edges.add((row['dst'], row['src'], row['kind']))
            return GraphResponse.model_validate({'nodes': nodes, 'edges': [
                {'src': src, 'dst': dst, 'kind': kind} for src, dst, kind in sorted(edges)]})
