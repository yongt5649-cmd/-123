"""SRS 第六节验收用例 T01–T10 全量端到端集成测试（真实 SQLite/FastAPI/NetworkX/LangGraph/RunWorker）。

说明：
- 模型生成与语义评审端口使用明确标记的隔离夹具，不发起真实付费请求；
- 独立验证 eval/knowledge_holdout/seal.json 的 8 项 SHA-256 冻结哈希未被改动；
- 不以本测试替代真实 DeepSeek 语义评测或人工核验题库。
"""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import threading
import time

from fastapi.testclient import TestClient
import pytest

from app.core.errors import AppError
from app.core.settings import PROJECT_ROOT, Settings
from app.db.database import Database
from app.knowledge_graph.service import GraphService
from app.main import create_app
from app.repositories.questions import import_questions
from app.schemas.business import DecisionInput, ProfileInput
from app.schemas.knowledge import EdgeRecord, GraphRelease, HumanReview, SourceManifest
from app.services.plans import PlanService
from app.services.profile import ProfileService
from conftest import candidate, question, seed_questions
from test_assessment import answer, paper
from test_plans import accept, body
from test_runs import make_factory, seed_index_and_chunk, wait_terminal


def test_holdout_seal_hashes_unchanged():
    """确保 eval/knowledge_holdout/v1.pending.json 与 7 个冻结 RAG 文件未被改动或调参。"""
    seal_path = PROJECT_ROOT / 'eval/knowledge_holdout/seal.json'
    seal = json.loads(seal_path.read_text(encoding='utf-8'))
    assert seal['status'] == 'pending_human_gold_review'
    assert seal['used_for_tuning'] is False
    for rel, expected in seal['files'].items():
        actual = hashlib.sha256((PROJECT_ROOT / rel).read_bytes()).hexdigest()
        assert actual == expected, f'{rel} hash drifted from frozen seal'


def test_t01_zero_budget_rejected_60_to_30_persists_after_restart_keeps_scores(tmp_path):
    """T01：输入零分钟拒绝；改 60 保存、提交正式核验题后再改 30；重启后新预算与旧成绩均保留。"""
    db_path = tmp_path / 't01.sqlite3'
    database = Database(db_path)
    database.initialize()
    seed_questions(database, count=2, main='K06', verified=True)
    settings = Settings(_env_file=None, database_path=db_path)

    with TestClient(create_app(settings, start_worker=False)) as client1:
        bad = client1.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 0})
        assert bad.status_code == 422 and set(bad.json()) == {'code', 'message', 'retryable'}

        ok60 = client1.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 60})
        assert ok60.status_code == 200 and ok60.json() == {'rev': 1}

        p = paper(client1, 'practice', 'K06')
        res = answer(client1, p, 'B')
        assert res.status_code == 200 and res.json()['counted'] is True

        ok30 = client1.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 30})
        assert ok30.status_code == 200

    # 模拟重启：新建应用实例重新打开同一 SQLite 文件。
    with TestClient(create_app(settings, start_worker=False)) as client2:
        home = client2.get('/api/v1/home').json()
        assert home['profile'] == {'goal': 'K30', 'days': 3, 'minutes': 30}
        k06 = next(s for s in home['stats'] if s['concept'] == 'K06')
        assert k06['answered'] == 1 and k06['hits'] == 1


def test_t02_skip_idempotent_retry_and_two_wrongs_issue_unseen_confirm(tmp_path):
    """T02：跳过不计错，同答重试只计一次，同主考点连续两次有效答错触发一道未见确认题。"""
    database = Database(tmp_path / 't02.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=5, main='K06', verified=True)
    settings = Settings(_env_file=None, database_path=database.path)

    with TestClient(create_app(settings, start_worker=False)) as client:
        # 1. 第 1 次有效错误 + 重试同一提交（同键与换键）仅计一次
        p1 = paper(client, 'practice', 'K06')
        q1 = p1['items'][0]['id']
        a1 = client.post(f"/api/v1/papers/{p1['id']}/answers", json={'qid': q1, 'choice': 'A'},
                         headers={'Idempotency-Key': 't02-retry-key'})
        a1_same_key = client.post(f"/api/v1/papers/{p1['id']}/answers", json={'qid': q1, 'choice': 'A'},
                                  headers={'Idempotency-Key': 't02-retry-key'})
        a1_new_key = client.post(f"/api/v1/papers/{p1['id']}/answers", json={'qid': q1, 'choice': 'A'},
                                 headers={'Idempotency-Key': 't02-retry-key-2'})
        assert a1.status_code == 200 and a1.json() == a1_same_key.json() == a1_new_key.json()

        # 2. 跳过一题：不计错、不增加分母、不打断连续错误序列
        p_skip = paper(client, 'practice', 'K06')
        q_skip = p_skip['items'][0]['id']
        skip_resp = answer(client, p_skip, None)
        assert skip_resp.status_code == 200
        assert skip_resp.json()['correct'] is None and skip_resp.json()['counted'] is False

        # 3. 第 2 次有效错误 -> 触发 confirm
        p2 = paper(client, 'practice', 'K06')
        q2 = p2['items'][0]['id']
        a2 = answer(client, p2, 'A')
        assert a2.status_code == 200 and a2.json()['next'] == 'confirm'

        # 4. 核对统计分母为 2（跳过未计入、重试未重复计分），确认卷抽取未见核验题
        k06 = next(s for s in client.get('/api/v1/home').json()['stats'] if s['concept'] == 'K06')
        assert k06['answered'] == 2 and k06['hits'] == 0

        confirm_p = paper(client, 'confirm', 'K06')
        confirm_qid = confirm_p['items'][0]['id']
        assert confirm_qid not in {q1, q_skip, q2}
        assert confirm_p['items'][0]['verified'] is True


def test_t03_prerequisite_cycle_blocked_with_nodes_and_cross_chapter_allowed(tmp_path):
    """T03：构造前置环被拒并提示涉及节点且保留旧图；允许跨章自由选学。"""
    database = Database(tmp_path / 't03.sqlite3')
    database.initialize()
    src_file = tmp_path / 'src.md'
    lic_file = tmp_path / 'LICENSE'
    src_file.write_bytes(b'# backprop\ncontent')
    lic_file.write_bytes(b'Apache-2.0')
    src_hash = hashlib.sha256(src_file.read_bytes()).hexdigest()
    lic_hash = hashlib.sha256(lic_file.read_bytes()).hexdigest()
    review = HumanReview(reviewer='SYNTHETIC_T03', reviewed_at='2026-12-26T00:00:00Z', note='隔离T03环检测夹具')
    source = SourceManifest(
        id='t03_src', title='T03', authors=['test'], url='https://example.org/src', version='v1',
        local_path='src.md', sha256=src_hash, license_note='Apache-2.0', license_url='https://example.org/lic',
        license_path='LICENSE', license_sha256=lic_hash, concepts=['K06', 'K30'], review=review,
    )
    service = GraphService(database)
    # 先发布合法边 K06 -> K30
    valid_rel = GraphRelease(edges=[
        EdgeRecord(src='K06', dst='K30', kind='requires_before', source_id='t03_src',
                   source_sha256=src_hash, locator='L1', rationale='先修', review=review)
    ])
    assert service.publish(valid_rel, [source], tmp_path, tmp_path / 'releases')['edges'] == 1

    # 再尝试发布含环关系 K06 -> K30 -> K06：必须 422 PREREQUISITE_CYCLE 且提示环内节点，旧图保留。
    cycle_rel = GraphRelease(edges=[
        EdgeRecord(src='K06', dst='K30', kind='requires_before', source_id='t03_src',
                   source_sha256=src_hash, locator='L1', rationale='先修', review=review),
        EdgeRecord(src='K30', dst='K06', kind='requires_before', source_id='t03_src',
                   source_sha256=src_hash, locator='L2', rationale='构造环', review=review),
    ])
    with pytest.raises(AppError) as exc_info:
        service.publish(cycle_rel, [source], tmp_path, tmp_path / 'releases')
    assert exc_info.value.status == 422 and exc_info.value.code == 'PREREQUISITE_CYCLE'
    assert 'K06' in exc_info.value.message and 'K30' in exc_info.value.message

    # 图谱保留原 1 条有效边；42 知识点（含第 6/7 章如 K38）可跨章自由浏览与生成讲义。
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)
    with TestClient(create_app(settings, runner_factory=factory)) as client:
        g = client.get('/api/v1/graph').json()
        assert len(g['nodes']) == 42 and len(g['edges']) == 1
        assert any(n['id'] == 'K38' and n['chapter'] == 7 for n in g['nodes'])
        # 跨章选学第 7 章 K38 不受 K30 先修阻塞。
        r = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K38', 'trigger_id': ''},
                        headers={'Idempotency-Key': 't03-cross-chapter'})
        assert r.status_code == 202
        st = wait_terminal(client, r.json()['run_id'])
        assert st['state'] == 'ready' and client.get(f"/api/v1/lessons/{st['result_id']}").json()['concept'] == 'K38'


def test_t04_70_minute_draft_vs_60_budget_reports_10_excess_and_repairs(tmp_path):
    """T04：60 分钟预算提交 70 分钟初稿，显式指出超 10 分钟并修订为 <=60 分钟合规候选。"""
    database = Database(tmp_path / 't04.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=1, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context, minutes_seq=(70, 60), task_id='t04_task', concept='K30')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        r = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 't04-budget'})
        st = wait_terminal(client, r.json()['run_id'])
        assert st['state'] == 'ready' and st['result_id'].startswith('plan_')
        assert any('10分钟' in e['reason'] for e in st['events'] if e['agent'] == 'reviewer')
        plan = client.get(f"/api/v1/plans/{st['result_id']}").json()['proposal']
        total = sum(t['minutes'] for t in plan['days'][0]['tasks'])
        assert total == 60


def test_t05_valid_citation_traceable_empty_store_and_forged_ref_rejected(tmp_path):
    """T05：有效引文可回查原文；空库与伪造引用编号均明确拒绝，不生成伪出处。"""
    database = Database(tmp_path / 't05.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=2, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory_ok, _ = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    # 1. 有效引文可从 /lessons/{id} 回查到 /chunks/{id} 原文
    with TestClient(create_app(settings, runner_factory=factory_ok)) as client:
        r = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 't05-valid'})
        st = wait_terminal(client, r.json()['run_id'])
        assert st['state'] == 'ready'
        lesson = client.get(f"/api/v1/lessons/{st['result_id']}").json()
        ref = lesson['sections'][0]['refs'][0]
        chunk = client.get(f'/api/v1/chunks/{ref}').json()
        assert chunk['locator'] == '反向传播 / L1-L5' and '链式法则' in chunk['body']

    # 2. 伪造引用编号被拒绝，不生成讲义
    def factory_forged(_db, _snap):
        bundle = factory_ok(_db, _snap)
        from app.agents.workflow import Ports
        bad_tutor = lambda _s: {'title': '伪引用讲义', 'claims': [{'text': '无依据结论', 'refs': ['forged_chunk_id']}]}
        return bundle.__class__(Ports(bundle.ports.diagnosis, bundle.ports.planner, bad_tutor, bundle.ports.reviewer),
                                bundle.retrieve, bundle.assess, [])

    with TestClient(create_app(settings, runner_factory=factory_forged)) as client:
        r2 = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                         headers={'Idempotency-Key': 't05-forged'})
        st2 = wait_terminal(client, r2.json()['run_id'])
        assert st2['state'] == 'failed' and st2['result_id'] == ''
        assert any('CITATION_NOT_RETRIEVED' in e['reason'] for e in st2['events'])

    # 3. 空库检索返回 needs_input，不伪造出处
    def factory_empty(_db, _snap):
        bundle = factory_ok(_db, _snap)
        return bundle.__class__(bundle.ports, lambda _s: None, bundle.assess, [])

    with TestClient(create_app(settings, runner_factory=factory_empty)) as client:
        r3 = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                         headers={'Idempotency-Key': 't05-empty'})
        st3 = wait_terminal(client, r3.json()['run_id'])
        assert st3['state'] == 'needs_input' and st3['result_id'] == ''


def test_t06_verified_updates_stats_unverified_practice_does_not(tmp_path):
    """T06：分别提交一道核验题与未核验生成题，两者均可练习反馈，仅核验题更新正式统计。"""
    database = Database(tmp_path / 't06.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    with database.transaction(write=True) as db:
        import_questions(db, [question('t06_v', 'K06', verified=True), question('t06_u', 'K29', verified=False)], allow_verified=True)
    settings = Settings(_env_file=None, database_path=database.path)

    with TestClient(create_app(settings, start_worker=False)) as client:
        pv = paper(client, 'practice', 'K06')
        rv = answer(client, pv, 'B').json()
        assert rv['counted'] is True and rv['correct'] is True and rv['explanation']

        pu = paper(client, 'practice', 'K29')
        ru = answer(client, pu, 'B').json()
        assert ru['counted'] is False and ru['correct'] is True and ru['next'] == 'practice_only' and ru['explanation']

        stats = {s['concept']: s for s in client.get('/api/v1/home').json()['stats']}
        assert stats['K06']['answered'] == 1 and stats['K06']['hits'] == 1
        assert stats['K29']['answered'] == 0 and stats['K29']['hits'] == 0


def test_t07_confirm_wrong_adjust_then_retest_pass_resume_switches_only_on_accept(tmp_path):
    """T07：确认题同错因答错生成补习候选并采纳，补习后复测答对建议恢复原路径，采纳后才切换。"""
    database = Database(tmp_path / 't07.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=5, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    task_seq = iter(['remediate_t07', 'resume_t07'])

    def dynamic_factory(_db, _snap):
        tid = next(task_seq)
        f, _ = make_factory(context, minutes_seq=(70, 60) if tid == 'remediate_t07' else (60,), task_id=tid, concept='K06')
        return f(_db, _snap)

    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)
    with TestClient(create_app(settings, runner_factory=dynamic_factory)) as client:
        base_plan = candidate(database, body('orig_t07', 60))
        accept(client, base_plan)

        answer(client, paper(client, 'practice', 'K06'), 'A')
        answer(client, paper(client, 'practice', 'K06'), 'A')
        cp = paper(client, 'confirm', 'K06')
        assert answer(client, cp, 'A').json()['next'] == 'adjust'

        r_adj = client.post('/api/v1/runs', json={'kind': 'adjust', 'concept': 'K06', 'trigger_id': cp['id']},
                            headers={'Idempotency-Key': 't07-adj'})
        st_adj = wait_terminal(client, r_adj.json()['run_id'])
        assert st_adj['state'] == 'ready'
        adj_plan = st_adj['result_id']
        comp = client.get(f'/api/v1/plans/{adj_plan}').json()
        assert comp['current']['id'] == base_plan and comp['proposal']['id'] == adj_plan
        assert accept(client, adj_plan).json()['active_id'] == adj_plan

        # 复测答对 -> 建议恢复原路径，未采纳前不自动覆盖补习计划
        rp = paper(client, 'retest', 'K06')
        assert answer(client, rp, 'B').json()['next'] == 'resume'
        r_res = client.post('/api/v1/runs', json={'kind': 'resume', 'concept': 'K06', 'trigger_id': rp['id']},
                            headers={'Idempotency-Key': 't07-res'})
        st_res = wait_terminal(client, r_res.json()['run_id'])
        assert st_res['state'] == 'ready'
        res_plan = st_res['result_id']
        assert client.get('/api/v1/home').json()['active_id'] == adj_plan
        assert accept(client, res_plan).json()['active_id'] == res_plan


def test_t08_retest_wrong_generates_basic_and_decline_keeps_original_plan(tmp_path):
    """T08：复测仍错生成更基础建议，学生拒绝后原计划仍生效且可自由选章。"""
    database = Database(tmp_path / 't08.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=3, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context, task_id='basic_t08', concept='K06')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        orig_plan = candidate(database, body('orig_t08', 40))
        accept(client, orig_plan)

        rp = paper(client, 'retest', 'K06')
        assert answer(client, rp, 'A').json()['next'] == 'basic'

        r = client.post('/api/v1/runs', json={'kind': 'basic', 'concept': 'K06', 'trigger_id': rp['id']},
                        headers={'Idempotency-Key': 't08-basic'})
        st = wait_terminal(client, r.json()['run_id'])
        assert st['state'] == 'ready'
        basic_plan = st['result_id']

        dec = client.post(f'/api/v1/plans/{basic_plan}/decision', json={'action': 'decline'},
                          headers={'Idempotency-Key': 't08-decline'})
        assert dec.status_code == 200 and dec.json()['active_id'] == orig_plan
        assert client.get(f'/api/v1/plans/{basic_plan}').json()['proposal']['status'] == 'declined'
        assert client.get('/api/v1/home').json()['active_id'] == orig_plan
        assert client.get('/api/v1/graph').status_code == 200


def test_t09_second_review_failure_stops_after_one_revision_with_audit_events(tmp_path):
    """T09：连续两轮评审不合格时仅修订一次即停止，不循环、不覆盖原计划且事件可查。"""
    database = Database(tmp_path / 't09.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=1, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, calls = make_factory(context, minutes_seq=(70, 70), task_id='over_t09', concept='K30')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        orig_plan = candidate(database, body('orig_t09', 40))
        accept(client, orig_plan)
        r = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 't09-run'})
        st = wait_terminal(client, r.json()['run_id'])
        assert st['state'] == 'failed' and st['result_id'] == ''
        review_events = [e for e in st['events'] if e['agent'] == 'reviewer']
        assert len(review_events) == 2 and max(e['revision'] for e in st['events']) == 1
        assert calls['planner'] == 2
        assert client.get('/api/v1/home').json()['active_id'] == orig_plan


def test_t10_score_persisted_before_timeout_and_retry_keeps_single_attempt(tmp_path):
    """T10：保存正式成绩后模拟模型超时并重试，计分仍为一次且旧计划保持可读有效。"""
    database = Database(tmp_path / 't10.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=2, minutes=60))
    seed_questions(database, count=3, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    started = threading.Event()
    release = threading.Event()
    attempt_num = [0]

    def factory_timeout_then_ok(_db, _snap):
        attempt_num[0] += 1
        if attempt_num[0] == 1:
            f, _ = make_factory(context, started_event=started, release_event=release, task_id='t10_late', concept='K06')
        else:
            f, _ = make_factory(context, task_id='t10_retry_ok', concept='K06')
        return f(_db, _snap)

    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)
    with TestClient(create_app(settings, runner_factory=factory_timeout_then_ok, timeout_seconds=0.15)) as client:
        orig_plan = candidate(database, body('orig_t10', 30))
        accept(client, orig_plan)

        p = paper(client, 'practice', 'K06')
        qid = p['items'][0]['id']
        a1 = client.post(f"/api/v1/papers/{p['id']}/answers", json={'qid': qid, 'choice': 'B'},
                         headers={'Idempotency-Key': 't10-score-1'})
        assert a1.status_code == 200 and a1.json()['counted'] is True

        # 第 1 次生成超时
        r1 = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                         headers={'Idempotency-Key': 't10-run-1'})
        assert started.wait(timeout=2.0)
        st1 = wait_terminal(client, r1.json()['run_id'], timeout=3.0)
        assert st1['state'] == 'timeout' and st1['result_id'] == ''
        release.set()
        time.sleep(0.1)

        # 重试答卷 + 新键重试生成：计分仍为 1 次、旧计划可读、重试生成成功
        a_retry = client.post(f"/api/v1/papers/{p['id']}/answers", json={'qid': qid, 'choice': 'B'},
                              headers={'Idempotency-Key': 't10-score-1'})
        assert a_retry.status_code == 200
        assert client.get(f'/api/v1/plans/{orig_plan}').status_code == 200
        assert client.get('/api/v1/home').json()['active_id'] == orig_plan

        r2 = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                         headers={'Idempotency-Key': 't10-run-2'})
        st2 = wait_terminal(client, r2.json()['run_id'], timeout=3.0)
        assert st2['state'] == 'ready' and st2['result_id'].startswith('plan_')
        with database.transaction() as db:
            assert db.execute('SELECT count(*) FROM attempt').fetchone()[0] == 1
