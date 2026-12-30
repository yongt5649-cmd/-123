"""全部审核字段是隔离测试夹具，不代表真实教材/关系获人工核验。"""
import json
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.core.errors import AppError
from app.core.settings import Settings
from app.knowledge_graph.service import GraphService
from app.main import create_app
from app.rag.chunking import chunk_markdown, markdown_units
from app.rag.files import digest, publish_lock
from app.rag.sources import source_text
from app.schemas.knowledge import EdgeRecord, GraphRelease, HumanReview, SourceManifest
from test_contract_and_edges import assert_shape, BASE


@pytest.fixture
def source(tmp_path):
    text = '# 隔离测试\n\n链式法则需要乘内层导数。\n\n## 计算图\n\n计算图描述依赖与反向传播。\n'
    (tmp_path / 'source.md').write_bytes(text.encode('utf-8'))
    (tmp_path / 'LICENSE').write_text('SYNTHETIC TEST ONLY', encoding='utf-8')
    return SourceManifest(id='synthetic', title='隔离测试资料', authors=['SYNTHETIC_TEST_ONLY'],
        url='https://example.invalid/test', version='fixture-v1', local_path='source.md',
        sha256=digest(text.encode()), license_note='SYNTHETIC TEST ONLY', license_url='https://example.invalid/license',
        license_path='LICENSE', license_sha256=digest(b'SYNTHETIC TEST ONLY'), concepts=['K06'],
        review=HumanReview(reviewer='SYNTHETIC_TEST_ONLY', reviewed_at='2026-12-26T00:00:00Z', note='不是实际人工审核'))


def edge(source, src='K06', dst='K30', kind='requires_before'):
    return EdgeRecord(src=src, dst=dst, kind=kind, source_id=source.id, source_sha256=source.sha256,
        locator='synthetic fixture L1', rationale='仅供隔离测试', review=source.review)


def test_pending_source_hash_and_paths_are_rejected(source, tmp_path):
    with pytest.raises(AppError, match='SOURCE_REVIEW_REQUIRED'):
        source_text(source.model_copy(update={'review': None}), tmp_path)
    with pytest.raises(AppError, match='SOURCE_PATH_INVALID'):
        source_text(source.model_copy(update={'local_path': '../missing'}), tmp_path)
    with pytest.raises(AppError, match='SOURCE_HASH_MISMATCH'):
        source_text(source.model_copy(update={'sha256': '0'*64}), tmp_path)
    assert source_text(source, tmp_path).startswith('# 隔离测试')


def test_chunks_are_stable_traceable_and_preserve_long_code_math(source):
    code = '```python\n' + 'x = 1\n'*120 + '```'
    formula = '$$\n' + r'\frac{dL}{dx}=\frac{dL}{dy}\frac{dy}{dx}' + '\n$$'
    text = '# 大段\n\n' + '自然段。'*80 + '\n\n' + code + '\n\n' + formula
    first = chunk_markdown(source, text)
    assert first == chunk_markdown(source, text)
    assert any(code in c.body for c in first)
    assert any(formula in c.body for c in first)
    assert all('/ L' in c.locator and c.version == source.version for c in first)
    assert [c.id for c in first] != [c.id for c in chunk_markdown(source.model_copy(update={'version': 'new'}), text)]


@pytest.mark.parametrize('text', ['```python\nx=1', '$$\nx=1', r'\[' + '\nx=1'])
def test_unclosed_protected_blocks_are_not_truncated(text):
    with pytest.raises(AppError, match='UNCLOSED_BLOCK'):
        list(markdown_units(text))


def test_publish_reviewed_graph_cycle_rollback_related_and_paths(database, source, tmp_path, profile):
    service = GraphService(database)
    release = GraphRelease(edges=[edge(source), edge(source, 'K03', 'K06'), edge(source, 'K12', 'K30', 'related'),
                                  edge(source, 'K30', 'K03', 'applied_to')])
    result = service.publish(release, [source], tmp_path, tmp_path / 'audit')
    assert result['changed'] and result['edges'] == 4
    assert service.prerequisites('K30') == ['K03', 'K06', 'K30']
    assert service.path('K03', 'K30') == ['K03', 'K06', 'K30']
    assert service.path('K12', 'K30') == []
    assert service.prerequisites('K42') == ['K42']  # 任意章可以浏览，不受目标章节锁定
    edges = service.get().model_dump()['edges']
    assert {'src': 'K30', 'dst': 'K12', 'kind': 'related'} in edges
    assert not service.publish(release, [source], tmp_path, tmp_path / 'audit')['changed']
    with database.transaction() as db:
        rev = db.execute('SELECT rev FROM profile').fetchone()[0]
    with pytest.raises(AppError, match='PREREQUISITE_CYCLE') as error:
        service.publish(GraphRelease(edges=release.edges + [edge(source, 'K30', 'K03')]), [source], tmp_path, tmp_path / 'audit')
    assert 'K03' in error.value.message and 'K30' in error.value.message
    assert service.get().model_dump()['edges'] == edges
    with database.transaction() as db:
        assert db.execute('SELECT rev FROM profile').fetchone()[0] == rev


@pytest.mark.parametrize('change,code', [({'review': None}, 'EDGE_REVIEW_REQUIRED'),
    ({'source_sha256': '0'*64}, 'EDGE_REVIEW_REQUIRED'), ({'src': 'UNKNOWN'}, 'CONCEPT_NOT_FOUND'),
    ({'dst': 'K06'}, 'INVALID_EDGE')])
def test_invalid_graph_release_preserves_old_graph(database, source, tmp_path, change, code):
    with pytest.raises(AppError, match=code):
        GraphService(database).publish(GraphRelease(edges=[edge(source).model_copy(update=change)]),
                                      [source], tmp_path, tmp_path / 'audit')
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM edge').fetchone()[0] == 0


def test_publish_lock_rejects_concurrent_writer_and_releases_on_error(tmp_path):
    with publish_lock(tmp_path):
        with pytest.raises(AppError, match='PUBLISH_BUSY'):
            with publish_lock(tmp_path):
                pass
    with publish_lock(tmp_path):
        pass


def test_graph_and_chunk_api_match_original_contract_and_get_is_read_only(database, tmp_path):
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=tmp_path / 'absent')
    contract = json.loads(BASE.read_text(encoding='utf-8'))
    with database.transaction(write=True) as db:
        db.execute("INSERT INTO chunk VALUES('historic','真实原文测试','v1','L1','only test','fixture','old')")
    with TestClient(create_app(settings)) as client:
        for path, key in [('/graph', '/graph'), ('/chunks/historic', '/chunks/{id}')]:
            result = client.get('/api/v1' + path)
            assert result.status_code == 200
            assert_shape(result.json(), contract['paths'][key]['get']['responses']['200']['content']['application/json']['schema'])
        assert len(client.get('/api/v1/graph').json()['nodes']) == 42
        assert client.get('/api/v1/graph').json()['edges'] == []
        assert client.get('/api/v1/chunks/not_found').status_code == 404
    assert not settings.vector_store_path.exists()
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM run').fetchone()[0] == 0
        assert db.execute('SELECT count(*) FROM receipt').fetchone()[0] == 0
