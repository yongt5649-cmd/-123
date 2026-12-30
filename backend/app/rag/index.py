"""先构建独立版本，校验后提交原文，最后原子切换活动指针。"""
from importlib.metadata import version as package_version
import json
import math
from pathlib import Path
from uuid import uuid4

from pydantic import Field
from typing import Literal

from app.core.errors import AppError
from app.db.database import Database
from app.rag.chunking import CHUNKER, chunk_markdown
from app.rag.embedding import Embedder
from app.rag.files import atomic_json, canonical, digest, publish_lock
from app.rag.ranking import TOKENIZER
from app.rag.sources import source_text
from app.rag.vector import ChromaVectors
from app.schemas.business import StrictModel
from app.schemas.knowledge import ChunkDocument, SourceManifest


class IndexManifest(StrictModel):
    schema_version: Literal[1] = 1
    version: str = Field(pattern=r'^[a-f0-9]{32}$')
    corpus_digest: str
    model: dict
    chunker: dict
    tokenizer: dict
    libraries: dict
    sources: list[SourceManifest]
    documents: list[ChunkDocument]


def load_index(root: Path, *, required: bool = True) -> IndexManifest | None:
    pointer = root / 'active.json'
    if not pointer.exists():
        if required:
            raise AppError(503, 'INDEX_NOT_READY', '尚无已审核且构建成功的活动索引，请先准备资料。')
        return None
    try:
        value = json.loads(pointer.read_text(encoding='utf-8'))
        name = value['version']
        if len(name) != 32 or any(c not in '0123456789abcdef' for c in name):
            raise ValueError('Invalid version')
        raw = (root / 'versions' / name / 'manifest.json').read_bytes()
        if digest(raw) != value['manifest_sha256']:
            raise ValueError('Manifest mismatch')
        manifest = IndexManifest.model_validate_json(raw)
        if manifest.version != name or manifest.tokenizer != TOKENIZER or manifest.chunker != CHUNKER:
            raise ValueError('Index parameters mismatch')
        if len({d.id for d in manifest.documents}) != len(manifest.documents) or not manifest.documents:
            raise ValueError('Invalid document ids')
        return manifest
    except (OSError, ValueError, KeyError, TypeError):
        raise AppError(503, 'INDEX_CORRUPT', '索引清单缺失、损坏或不兼容，请恢复上一有效版本。') from None


def verify_rows(db, documents: list[ChunkDocument]):
    for document in documents:
        row = db.execute('SELECT * FROM chunk WHERE id=?', (document.id,)).fetchone()
        expected = document.model_dump(include={'title', 'version', 'locator', 'body', 'license_note'})
        if row is None or any(row[key] != value for key, value in expected.items()):
            raise AppError(503, 'CHUNK_INTEGRITY_ERROR', '原文与索引快照不一致，停止发布或引用。')
        tags = {r[0] for r in db.execute('SELECT concept_id FROM tag WHERE chunk_id=?', (document.id,))}
        if tags != set(document.concepts):
            raise AppError(503, 'CHUNK_INTEGRITY_ERROR', '片段知识点标签与索引不一致。')


class IndexBuilder:
    def __init__(self, database: Database, root: Path, embedder: Embedder, vectors=None):
        self.database, self.root, self.embedder = database, root, embedder
        self.vectors = vectors or ChromaVectors()

    def build(self, sources: list[SourceManifest], source_root: Path) -> dict:
        if not sources or len({s.id for s in sources}) != len(sources):
            raise AppError(422, 'INVALID_CORPUS', '资料清单为空或来源ID重复。')
        documents = []
        for source in sorted(sources, key=lambda s: s.id):
            documents.extend(chunk_markdown(source, source_text(source, source_root)))
        with self.database.transaction() as db:
            known = {r[0] for r in db.execute('SELECT id FROM concept')}
            if any(set(d.concepts) - known for d in documents):
                raise AppError(422, 'CONCEPT_NOT_FOUND', '资料包含未知知识点标签。')
        fingerprint = digest(canonical({'sources': [s.model_dump() for s in sorted(sources, key=lambda s: s.id)],
            'model': self.embedder.identity, 'chunker': CHUNKER, 'tokenizer': TOKENIZER}))
        with publish_lock(self.root):
            current = load_index(self.root, required=False)
            if current and current.corpus_digest == fingerprint:
                with self.database.transaction() as db:
                    verify_rows(db, current.documents)
                self.vectors.verify(self.root / 'versions' / current.version / 'chroma', {d.id for d in current.documents})
                return {'version': current.version, 'chunks': len(current.documents), 'changed': False}
            name = uuid4().hex
            folder = self.root / 'versions' / name
            folder.mkdir(parents=True)
            vectors = self.embedder.documents([d.body for d in documents])
            dim = self.embedder.identity['dimension']
            if (len(vectors) != len(documents) or any(len(v) != dim or not all(math.isfinite(x) for x in v)
                    or not math.isclose(sum(x*x for x in v), 1, abs_tol=1e-4) for v in vectors)):
                raise AppError(503, 'EMBEDDING_INVALID', '向量数量、维度或归一化校验失败。')
            self.vectors.build(folder / 'chroma', [d.id for d in documents], vectors)
            manifest = IndexManifest(version=name, corpus_digest=fingerprint, model=self.embedder.identity,
                chunker=CHUNKER, tokenizer=TOKENIZER,
                libraries={p: package_version(p) for p in ('chromadb', 'rank-bm25', 'networkx')},
                sources=sources, documents=documents)
            atomic_json(folder / 'manifest.json', manifest.model_dump())
            with self.database.transaction(write=True) as db:
                for document in documents:
                    exists = db.execute('SELECT id FROM chunk WHERE id=?', (document.id,)).fetchone()
                    if exists:
                        verify_rows(db, [document])
                    else:
                        db.execute('INSERT INTO chunk(id,title,version,locator,body,license_note,index_version) VALUES(?,?,?,?,?,?,?)',
                            (document.id, document.title, document.version, document.locator, document.body, document.license_note, name))
                        db.executemany('INSERT INTO tag(chunk_id,concept_id) VALUES(?,?)', [(document.id, c) for c in document.concepts])
                verify_rows(db, documents)
                # 索引更新使生成中的旧画像候选失效；旧active计划/引用/片段均保留。
                db.execute('UPDATE profile SET rev=rev+1 WHERE id=1')
            # 此前任一步失败，旧active.json完全不动。未引用版本保留供排查。
            atomic_json(self.root / 'active.json', {'schema_version': 1, 'version': name,
                'manifest_sha256': digest((folder / 'manifest.json').read_bytes())})
            return {'version': name, 'chunks': len(documents), 'changed': True}
