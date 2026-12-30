"""Chroma仅收显式向量；禁用默认Embedding函数与遥测。"""
from pathlib import Path

from app.core.errors import AppError


class ChromaVectors:
    @staticmethod
    def _client(path: Path):
        import chromadb
        from chromadb.config import Settings
        return chromadb.PersistentClient(path=str(path), settings=Settings(anonymized_telemetry=False))

    def _existing(self, path: Path):
        if not (path / 'chroma.sqlite3').is_file():
            raise AppError(503, 'INDEX_CORRUPT', '向量库缺失，停止检索。')
        try:
            return self._client(path).get_collection(name='chunks', embedding_function=None)
        except Exception:
            raise AppError(503, 'INDEX_CORRUPT', '向量集合损坏或无法读取，停止检索。') from None

    def verify(self, path: Path, expected_ids: set[str]):
        collection = self._existing(path)
        try:
            if set(collection.get(include=[])['ids']) != expected_ids:
                raise AppError(503, 'INDEX_CORRUPT', '向量与原文片段编号集合不一致。')
        except AppError:
            raise
        except Exception:
            raise AppError(503, 'INDEX_CORRUPT', '向量集合校验失败。') from None

    def build(self, path: Path, ids: list[str], vectors: list[list[float]]):
        import numpy as np
        collection = self._client(path).create_collection(name='chunks', embedding_function=None,
                                                         configuration={'hnsw': {'space': 'cosine'}})
        collection.add(ids=ids, embeddings=vectors, metadatas=[{'cid': key} for key in ids])
        saved = collection.get(include=['embeddings'])
        actual = dict(zip(saved['ids'], saved['embeddings']))
        if set(actual) != set(ids) or any(not np.allclose(actual[key], vector, atol=1e-6)
                                         for key, vector in zip(ids, vectors)):
            raise AppError(503, 'VECTOR_VERIFY_FAILED', '向量写入数量或回查不一致，保留旧索引。')

    def search(self, path: Path, vector: list[float], eligible: set[str]) -> list[str]:
        if not eligible:
            return []
        collection = self._existing(path)
        try:
            result = collection.query(query_embeddings=[vector], n_results=min(10, len(eligible)),
                                      where={'cid': {'$in': sorted(eligible)}}, include=['distances'])
        except Exception:
            raise AppError(503, 'INDEX_CORRUPT', '向量检索失败，请检查模型维度与索引。') from None
        # HNSW距离相同的结果按稳定编号排序；不相加语义/词频原始分数。
        return [key for _, key in sorted(zip(result['distances'][0], result['ids'][0]))]
