"""同一固定索引快照上筛选、两路召回、RRF及逐结论引用资格校验。"""
from dataclasses import dataclass
from pathlib import Path
import math

from app.core.errors import AppError
from app.db.database import Database
from app.rag.embedding import Embedder
from app.rag.index import load_index, verify_rows
from app.rag.ranking import lexical_rank, rrf
from app.rag.vector import ChromaVectors
from app.schemas.knowledge import ChunkDocument, ChunkResponse


@dataclass(frozen=True)
class RetrievalContext:
    index_version: str
    documents: tuple[ChunkDocument, ...]
    scores: tuple[tuple[str, float], ...]
    dense_ids: tuple[str, ...]
    lexical_ids: tuple[str, ...]


class Retriever:
    def __init__(self, database: Database, root: Path, embedder: Embedder, vectors=None):
        self.database, self.root, self.embedder = database, root, embedder
        self.vectors = vectors or ChromaVectors()

    def search(self, text: str, *, concepts: list[str] | None = None, chapters: list[int] | None = None) -> RetrievalContext:
        if not isinstance(text, str) or not text.strip() or len(text) > 10000:
            raise AppError(422, 'QUERY_INVALID', '检索查询为空或过长。')
        manifest = load_index(self.root)
        if manifest.model != self.embedder.identity:
            raise AppError(503, 'EMBEDDING_VERSION_MISMATCH', '查询模型与活动索引不一致，拒绝混用向量。')
        with self.database.transaction() as db:
            known = {r['id']: r['chapter'] for r in db.execute('SELECT id,chapter FROM concept')}
            if (concepts is not None and (not concepts or set(concepts) - set(known))
                    or chapters is not None and (not chapters or any(type(c) is not int or c not in range(1, 8) for c in chapters))):
                raise AppError(422, 'FILTER_INVALID', '考点或章节筛选无效。')
            verify_rows(db, manifest.documents)
        eligible = {d.id for d in manifest.documents
                    if (concepts is None or set(d.concepts).intersection(concepts))
                    and (chapters is None or any(known[c] in chapters for c in d.concepts))}
        if not eligible:
            raise AppError(422, 'RETRIEVAL_EMPTY', '筛选范围没有可用资料，请补充资料。')
        vector_path = self.root / 'versions' / manifest.version / 'chroma'
        self.vectors.verify(vector_path, {d.id for d in manifest.documents})
        vector = self.embedder.query(text)
        if (len(vector) != manifest.model['dimension'] or not all(math.isfinite(x) for x in vector)
                or not math.isclose(sum(x*x for x in vector), 1, abs_tol=1e-4)):
            raise AppError(503, 'EMBEDDING_INVALID', '查询向量维度或归一化不一致。')
        dense = self.vectors.search(vector_path, vector, eligible)
        lexical = lexical_rank(text, {d.id: d.body for d in manifest.documents}, eligible)
        if set(dense) - eligible:
            raise AppError(503, 'INDEX_CORRUPT', '向量召回越过本次资料范围，停止检索。')
        scores = rrf(dense, lexical)
        if not scores:
            raise AppError(422, 'RETRIEVAL_EMPTY', '没有可用证据，请补充资料。')
        lookup = {d.id: d for d in manifest.documents}
        return RetrievalContext(manifest.version, tuple(lookup[key] for key, _ in scores), tuple(scores), tuple(dense), tuple(lexical))


def validate_citations(database: Database, references: list[str], context: RetrievalContext) -> list[ChunkResponse]:
    if not references:
        raise AppError(422, 'CITATION_REQUIRED', '结论没有有效引用，不得发布。')
    lookup = {document.id: document for document in context.documents}
    if any(ref not in lookup for ref in references):
        raise AppError(422, 'CITATION_NOT_RETRIEVED', '引用不属于本次召回，不得发布该结论。')
    selected = [lookup[key] for key in dict.fromkeys(references)]
    with database.transaction() as db:
        verify_rows(db, selected)
    # 这里只保证资格与原文完整性；“是否支持结论”仍由4.4 Reviewer检查。
    return [ChunkResponse.model_validate(d.model_dump(include={'title', 'version', 'locator', 'body'})) for d in selected]
