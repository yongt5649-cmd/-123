"""真实Chroma+BM25持久化，Embedding用明确合成向量隔离规则测试。"""
import json
import math
from pathlib import Path

import pytest

from app.core.errors import AppError
from app.rag.chunking import chunk_markdown
from app.rag.files import atomic_json
from app.rag.index import IndexBuilder, load_index
from app.rag.ranking import lexical_rank, rrf, tokenize
from app.rag.retrieval import Retriever, validate_citations
from app.rag.vector import ChromaVectors
from test_knowledge_sources_graph import source


class SyntheticEmbedding:
    identity = {'model': 'SYNTHETIC_TEST_ONLY', 'dimension': 3, 'revision': 'fixture'}

    @staticmethod
    def documents(texts):
        vectors = []
        for text in texts:
            vector = [float(text.count('链式') + 1), float(text.count('计算图') + 1), 1.0]
            size = math.sqrt(sum(x*x for x in vector))
            vectors.append([x / size for x in vector])
        return vectors

    def query(self, text):
        return self.documents([text])[0]


@pytest.fixture
def built(database, source, tmp_path):
    root = tmp_path / 'index'
    embedder = SyntheticEmbedding()
    builder = IndexBuilder(database, root, embedder)
    result = builder.build([source], tmp_path)
    return root, embedder, builder, result


def test_rrf_exact_formula_ties_duplicates_and_cutoff():
    result = rrf(['b', 'a'], ['a', 'b'])
    assert [key for key, score in result] == ['a', 'b']
    assert result[0][1] == 1/61 + 1/62
    assert rrf(['a', 'a'], []) == [('a', 1/61)]
    assert len(rrf([str(i) for i in range(12)], [])) == 5


def test_frozen_tokenizer_and_lexical_filter():
    assert tokenize('链式法则 Tensor_1') == ['链', '式', '法', '则', '链式', '式法', '法则', 'tensor_1']
    docs = {'a': '链式法则', 'b': '计算图', 'c': '链式导数'}
    assert 'b' not in lexical_rank('链式', docs, set(docs))
    assert lexical_rank('链式', docs, {'c'}) == ['c']
    assert lexical_rank('zzz', docs, set(docs)) == []


def test_real_chroma_build_idempotent_restart_filter_and_citation(database, source, tmp_path, built):
    root, embedder, builder, result = built
    assert not builder.build([source], tmp_path)['changed']
    # 新建读取对象，重用同一磁盘数据；另有独立进程脚本验证真正重启。
    context = Retriever(database, root, SyntheticEmbedding()).search('链式法则', concepts=['K06'], chapters=[1])
    assert context.index_version == result['version']
    assert context.dense_ids and context.lexical_ids
    assert all(d.concepts == ['K06'] for d in context.documents)
    assert validate_citations(database, [context.documents[0].id], context)[0].body
    assert len({d.id for d in context.documents}) == len(context.documents)
    with pytest.raises(AppError, match='CITATION_NOT_RETRIEVED'):
        validate_citations(database, ['fake'], context)
    with pytest.raises(AppError, match='CITATION_REQUIRED'):
        validate_citations(database, [], context)
    with pytest.raises(AppError, match='RETRIEVAL_EMPTY'):
        Retriever(database, root, embedder).search('test', chapters=[7])
    with pytest.raises(AppError, match='FILTER_INVALID'):
        Retriever(database, root, embedder).search('test', concepts=['unknown'])


def test_existing_but_not_retrieved_reference_is_rejected(database, built):
    root, embedder, _, _ = built
    context = Retriever(database, root, embedder).search('链式')
    with database.transaction(write=True) as db:
        db.execute("INSERT INTO chunk VALUES('other','x','v','L1','not retrieved','test','historic')")
    with pytest.raises(AppError, match='CITATION_NOT_RETRIEVED'):
        validate_citations(database, ['other'], context)


def test_source_unreviewed_and_failed_build_do_not_switch(database, source, tmp_path, built):
    root, embedder, builder, first = built
    pointer = (root / 'active.json').read_bytes()
    with pytest.raises(AppError, match='SOURCE_REVIEW_REQUIRED'):
        builder.build([source.model_copy(update={'review': None})], tmp_path)

    class FailedVectors:
        def build(self, *args):
            raise RuntimeError('isolated simulated persistence failure')

    changed = source.model_copy(update={'version': 'v2'})
    with pytest.raises(RuntimeError, match='isolated'):
        IndexBuilder(database, root, embedder, FailedVectors()).build([changed], tmp_path)
    assert (root / 'active.json').read_bytes() == pointer
    assert Retriever(database, root, embedder).search('链式').index_version == first['version']


def test_old_chunks_and_context_remain_readable_after_index_switch(database, source, tmp_path, built):
    root, embedder, builder, first = built
    context = Retriever(database, root, embedder).search('链式')
    second = builder.build([source.model_copy(update={'version': 'v2'})], tmp_path)
    assert second['version'] != first['version']
    assert validate_citations(database, [context.documents[0].id], context)
    assert load_index(root).version == second['version']


def test_sql_tampering_stops_search_and_citation(database, built):
    root, embedder, _, _ = built
    context = Retriever(database, root, embedder).search('链式')
    with database.transaction(write=True) as db:
        db.execute('UPDATE chunk SET body=? WHERE id=?', ('tampered', context.documents[0].id))
    with pytest.raises(AppError, match='CHUNK_INTEGRITY_ERROR'):
        Retriever(database, root, embedder).search('链式')
    with pytest.raises(AppError, match='CHUNK_INTEGRITY_ERROR'):
        validate_citations(database, [context.documents[0].id], context)


def test_empty_missing_corrupt_manifest_and_model_mismatch(database, tmp_path, built):
    root, embedder, _, _ = built
    with pytest.raises(AppError, match='INDEX_NOT_READY'):
        Retriever(database, tmp_path / 'none', embedder).search('test')
    class WrongModel(SyntheticEmbedding):
        identity = dict(SyntheticEmbedding.identity, revision='wrong')
    with pytest.raises(AppError, match='EMBEDDING_VERSION_MISMATCH'):
        Retriever(database, root, WrongModel()).search('test')
    pointer = json.loads((root / 'active.json').read_text())
    path = root / 'versions' / pointer['version'] / 'manifest.json'
    path.write_text('{}')
    with pytest.raises(AppError, match='INDEX_CORRUPT'):
        load_index(root)


def test_pointer_path_escape_is_rejected(tmp_path):
    atomic_json(tmp_path / 'active.json', {'version': '../escape', 'manifest_sha256': 'x'})
    with pytest.raises(AppError, match='INDEX_CORRUPT'):
        load_index(tmp_path)


def test_invalid_embedding_keeps_pointer_absent(database, source, tmp_path):
    class InvalidEmbedding(SyntheticEmbedding):
        def documents(self, texts):
            return [[float('nan'), 0, 0] for text in texts]
    with pytest.raises(AppError, match='EMBEDDING_INVALID'):
        IndexBuilder(database, tmp_path / 'index', InvalidEmbedding()).build([source], tmp_path)
    assert not (tmp_path / 'index/active.json').exists()


def test_sql_failure_rolls_back_new_chunks_and_preserves_active(database, source, tmp_path, built, monkeypatch):
    import app.rag.index as module
    root, embedder, builder, _ = built
    pointer = (root / 'active.json').read_bytes()
    with database.transaction() as db:
        before = db.execute('SELECT count(*) FROM chunk').fetchone()[0]
    def fail(*args):
        raise RuntimeError('isolated verify failure after insert')
    monkeypatch.setattr(module, 'verify_rows', fail)
    with pytest.raises(RuntimeError, match='isolated'):
        builder.build([source.model_copy(update={'version': 'v2'})], tmp_path)
    assert (root / 'active.json').read_bytes() == pointer
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM chunk').fetchone()[0] == before


def test_pointer_failure_leaves_old_index_readable(database, source, tmp_path, built, monkeypatch):
    import app.rag.index as module
    root, embedder, builder, _ = built
    old = (root / 'active.json').read_bytes()
    actual = module.atomic_json
    def fail_pointer(path, value):
        if path.name == 'active.json':
            raise OSError('isolated pointer failure')
        return actual(path, value)
    monkeypatch.setattr(module, 'atomic_json', fail_pointer)
    with pytest.raises(OSError, match='isolated'):
        builder.build([source.model_copy(update={'version': 'v2'})], tmp_path)
    assert (root / 'active.json').read_bytes() == old
    assert Retriever(database, root, embedder).search('链式')


def test_missing_vector_collection_and_id_mismatch_are_detected(database, built):
    root, embedder, builder, _ = built
    manifest = load_index(root)
    collection = ChromaVectors._client(root / 'versions' / manifest.version / 'chroma').get_collection('chunks')
    collection.delete(ids=[manifest.documents[0].id])
    with pytest.raises(AppError, match='INDEX_CORRUPT'):
        Retriever(database, root, embedder).search('链式')


def test_changing_tags_creates_new_chunk_identity_and_preserves_history(database, source, tmp_path, built):
    root, embedder, builder, _ = built
    old = load_index(root)
    builder.build([source.model_copy(update={'concepts': ['K30']})], tmp_path)
    current = load_index(root)
    assert set(d.id for d in old.documents).isdisjoint(d.id for d in current.documents)
    with database.transaction() as db:
        for document in old.documents:
            assert db.execute('SELECT body FROM chunk WHERE id=?', (document.id,)).fetchone()[0] == document.body


def test_concurrent_build_lock_prevents_partial_switch(database, source, tmp_path, built):
    from app.rag.files import publish_lock
    root, _, builder, _ = built
    with publish_lock(root):
        with pytest.raises(AppError, match='PUBLISH_BUSY'):
            builder.build([source], tmp_path)


def test_zero_query_vector_is_rejected(database, built):
    root, _, _, _ = built
    class ZeroQuery(SyntheticEmbedding):
        def query(self, text):
            return [0.0, 0.0, 0.0]
    with pytest.raises(AppError, match='EMBEDDING_INVALID'):
        Retriever(database, root, ZeroQuery()).search('链式')
