"""Step 4.4-04 持久队列、可信快照、超时/迟到/重启与事务发布隔离验证。

所有生成与语义判定均使用隔离夹具端口，不发起任何真实付费请求。
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import threading
import time
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from app.agents.workflow import Ports, Snapshot
from app.core.settings import Settings
from app.db.database import Database
from app.main import create_app
from app.rag.chunking import CHUNKER
from app.rag.files import atomic_json, digest
from app.rag.index import IndexManifest
from app.rag.ranking import TOKENIZER
from app.rag.retrieval import RetrievalContext
from app.repositories.common import parse
from app.schemas.business import DecisionInput, ProfileInput, RunContext, RunInput
from app.schemas.knowledge import ChunkDocument
from app.services.plans import PlanService
from app.services.profile import ProfileService
from app.services.runs import ExecutionBundle, LessonService, RunService
from conftest import candidate, seed_questions
from test_assessment import answer, paper
from test_contract_and_edges import BASE as OPENAPI_BASE, assert_shape
from test_plans import accept, body


def seed_index_and_chunk(
    database: Database,
    vector_root: Path,
    *,
    version: str = 'a' * 32,
) -> RetrievalContext:
    """在临时目录与临时库写入最小一致的索引指针与原文片段（仅隔离测试）。"""
    doc = ChunkDocument(
        id='chunk_isolated_1',
        source_id='isolated_src',
        title='隔离测试讲义',
        version='v1',
        locator='反向传播 / L1-L5',
        body='反向传播依据链式法则从输出层向输入层计算梯度。',
        license_note='ISOLATED_TEST_ONLY',
        concepts=['K06', 'K29', 'K30'],
    )
    with database.transaction(write=True) as db:
        db.execute(
            'INSERT INTO chunk(id,title,version,locator,body,license_note,index_version) VALUES(?,?,?,?,?,?,?)',
            (doc.id, doc.title, doc.version, doc.locator, doc.body, doc.license_note, version),
        )
        for cid in doc.concepts:
            db.execute('INSERT INTO tag(chunk_id,concept_id) VALUES(?,?)', (doc.id, cid))
    manifest = IndexManifest(
        version=version,
        corpus_digest='0' * 64,
        model={'name': 'ISOLATED', 'revision': 'rev', 'dimension': 512, 'pooling': 'CLS', 'normalized': True},
        chunker=CHUNKER,
        tokenizer=TOKENIZER,
        libraries={'chromadb': 'test', 'rank-bm25': 'test', 'networkx': 'test'},
        sources=[],
        documents=[doc],
    )
    vdir = vector_root / 'versions' / version
    vdir.mkdir(parents=True, exist_ok=True)
    atomic_json(vdir / 'manifest.json', manifest.model_dump())
    atomic_json(vector_root / 'active.json', {
        'schema_version': 1,
        'version': version,
        'manifest_sha256': digest((vdir / 'manifest.json').read_bytes()),
    })
    return RetrievalContext(version, (doc,), ((doc.id, 0.03),), (doc.id,), (doc.id,))


def make_factory(
    context: RetrievalContext,
    *,
    minutes_seq: tuple[int, ...] = (30,),
    task_id: str = 'gen_task_1',
    concept: str = 'K30',
    judgments: list[tuple[bool, str]] | None = None,
    delay: float = 0.0,
    started_event: threading.Event | None = None,
    release_event: threading.Event | None = None,
    calls: dict | None = None,
    on_before_return=None,
):
    counts = calls if calls is not None else {'diagnosis': 0, 'planner': 0, 'tutor': 0, 'semantic': 0}

    def factory(_database: Database, _snapshot):
        rev_minutes = list(minutes_seq)
        outcomes = list(judgments or [(True, 'appropriate')])

        def diagnose(state):
            counts['diagnosis'] += 1
            if started_event is not None:
                started_event.set()
            if release_event is not None:
                release_event.wait(timeout=5.0)
            if delay > 0:
                time.sleep(delay)
            return {
                'action': 'proceed',
                'evidence_ids': list(state['snapshot']['evidence_ids']),
                'summary': '隔离测试诊断：按现有证据继续规划。',
            }

        def plan(state):
            counts['planner'] += 1
            idx = min(int(state.get('revision', 0)), len(rev_minutes) - 1)
            return {
                'reason': f'隔离测试计划（第{idx + 1}稿）',
                'days': [{'day': 1, 'tasks': [{'id': task_id, 'concept': concept, 'minutes': rev_minutes[idx], 'criterion': '完成推导与练习'}]}],
                'deferred': [],
            }

        def tutor(state):
            counts['tutor'] += 1
            if state['snapshot']['context']['kind'] == 'lesson':
                if started_event is not None:
                    started_event.set()
                if release_event is not None:
                    release_event.wait(timeout=5.0)
                if delay > 0:
                    time.sleep(delay)
            return {
                'title': '链式法则与反向传播讲义',
                'claims': [{'text': '反向传播依据链式法则按反序计算梯度。', 'refs': [context.documents[0].id]}],
            }

        def assess(_payload):
            counts['semantic'] += 1
            supported, diff = outcomes.pop(0) if outcomes else (True, 'appropriate')
            if on_before_return is not None:
                on_before_return()
            return {'claims': [{'claim_no': 1, 'supported': supported, 'difficulty': diff, 'reason': 'ISOLATED_TEST_OK'}]}

        def reviewer_unused(_state):
            raise AssertionError('reviewed_ports must wrap reviewer')

        return ExecutionBundle(
            ports=Ports(diagnose, plan, tutor, reviewer_unused),
            retrieve=lambda _snap: context,
            assess=assess,
            usage_records=[{'agent': 'diagnosis', 'usage': {'prompt_tokens': 12, 'completion_tokens': 8, 'total_tokens': 20}}],
        )

    return factory, counts


def wait_terminal(client: TestClient, run_id: str, timeout: float = 5.0) -> dict:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        resp = client.get(f'/api/v1/runs/{run_id}')
        assert resp.status_code == 200
        data = resp.json()
        if data['state'] in ('ready', 'needs_input', 'failed', 'timeout', 'interrupted'):
            return data
        time.sleep(0.02)
    raise AssertionError(f'run {run_id} did not reach terminal state within {timeout}s')


def test_all_twelve_openapi_paths_and_new_responses_match_contract(tmp_path):
    database = Database(tmp_path / 'contract.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, calls = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)
    contract = json.loads(OPENAPI_BASE.read_text(encoding='utf-8'))

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        live_paths = client.get('/api/v1/openapi.json').json()['paths']
        for path in contract['paths']:
            assert f'/api/v1{path}' in live_paths

        created = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                              headers={'Idempotency-Key': 'contract-lesson'})
        assert created.status_code == 202
        assert_shape(created.json(), contract['paths']['/runs']['post']['responses']['202']['content']['application/json']['schema'])
        run_id = created.json()['run_id']

        status_data = wait_terminal(client, run_id)
        assert status_data['state'] == 'ready' and status_data['result_id'].startswith('lesson_')
        assert_shape(status_data, contract['paths']['/runs/{id}']['get']['responses']['200']['content']['application/json']['schema'])

        # 普通 GET 多次轮询严格只读，零新增模型调用。
        before_calls = dict(calls)
        for _ in range(4):
            assert client.get(f'/api/v1/runs/{run_id}').json() == status_data
        assert calls == before_calls

        lesson_resp = client.get(f"/api/v1/lessons/{status_data['result_id']}")
        assert lesson_resp.status_code == 200
        assert_shape(lesson_resp.json(), contract['paths']['/lessons/{id}']['get']['responses']['200']['content']['application/json']['schema'])
        ref = lesson_resp.json()['sections'][0]['refs'][0]
        assert client.get(f'/api/v1/chunks/{ref}').status_code == 200
        assert client.get('/api/v1/lessons/missing_lesson').status_code == 404
        assert client.get('/api/v1/runs/missing_run').status_code == 404


def test_post_runs_idempotency_conflict_and_concurrent_dedup(tmp_path):
    database = Database(tmp_path / 'idem.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, calls = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        payload = {'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''}
        first = client.post('/api/v1/runs', json=payload, headers={'Idempotency-Key': 'same-key'})
        second = client.post('/api/v1/runs', json=payload, headers={'Idempotency-Key': 'same-key'})
        assert first.status_code == 202 and second.status_code == 202
        assert first.json() == second.json()

        conflict = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                               headers={'Idempotency-Key': 'same-key'})
        assert conflict.status_code == 409 and conflict.json()['code'] == 'IDEMPOTENCY_CONFLICT'

        wait_terminal(client, first.json()['run_id'])
        assert calls['tutor'] == 1

    # 并发使用同一请求键入队，应只创建 1 条 run 记录且返回一致 run_id。
    service = RunService(database, vector_root)
    def enqueue_once(_):
        return service.enqueue(RunInput(kind='lesson', concept='K30', trigger_id=''), 'concurrent-key').run_id
    with ThreadPoolExecutor(max_workers=4) as pool:
        ids = list(pool.map(enqueue_once, range(4)))
    assert len(set(ids)) == 1
    with database.transaction() as db:
        assert db.execute("SELECT count(*) FROM run WHERE request_key='concurrent-key'").fetchone()[0] == 1


def test_trigger_validation_and_cross_route_idempotency(tmp_path):
    database = Database(tmp_path / 'validate.sqlite3')
    database.initialize()
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory, start_worker=False)) as client:
        # 缺少档案 -> 409
        assert client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                           headers={'Idempotency-Key': 'no-profile'}).status_code == 409
        ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
        seed_questions(database, count=2, main='K06', verified=True)

        # 缺少 Idempotency-Key -> 422；未知知识点 -> 422；不存在触发卷 -> 404
        assert client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''}).status_code == 422
        assert client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K999', 'trigger_id': ''},
                           headers={'Idempotency-Key': 'bad-concept'}).status_code == 422
        assert client.post('/api/v1/runs', json={'kind': 'adjust', 'concept': 'K06', 'trigger_id': 'missing_paper'},
                           headers={'Idempotency-Key': 'bad-paper'}).status_code == 404

        # 触发卷考点不匹配 -> 422
        p = client.post('/api/v1/papers', json={'kind': 'practice', 'concept': 'K06'},
                        headers={'Idempotency-Key': 'shared-cross-route'}).json()
        mismatch = client.post('/api/v1/runs', json={'kind': 'adjust', 'concept': 'K30', 'trigger_id': p['id']},
                               headers={'Idempotency-Key': 'mismatch-paper'})
        assert mismatch.status_code == 422 and mismatch.json()['code'] == 'TRIGGER_CONCEPT_MISMATCH'

        # 跨路由复用同一 Idempotency-Key -> 409 IDEMPOTENCY_CONFLICT
        cross = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                            headers={'Idempotency-Key': 'shared-cross-route'})
        assert cross.status_code == 409 and cross.json()['code'] == 'IDEMPOTENCY_CONFLICT'


def test_trusted_snapshot_adjust_with_single_revision_and_user_adoption(tmp_path):
    database = Database(tmp_path / 'adjust.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=5, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    # 70 分钟初稿触发一次 Reviewer 修订，修订为 60 分钟后通过。
    factory, calls = make_factory(context, minutes_seq=(70, 60), task_id='remediate_k06', concept='K06')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        old_plan = candidate(database, body('old_active', 20))
        assert accept(client, old_plan).status_code == 200

        answer(client, paper(client, 'practice', 'K06'), 'A')
        answer(client, paper(client, 'practice', 'K06'), 'A')
        confirm_paper = paper(client, 'confirm', 'K06')
        ans = answer(client, confirm_paper, 'A')
        assert ans.json()['next'] == 'adjust'

        # 空 trigger_id 的 adjust 必须被 scheduler 拦截为 needs_input，零模型调用。
        fake_adjust = client.post('/api/v1/runs', json={'kind': 'adjust', 'concept': 'K06', 'trigger_id': ''},
                                  headers={'Idempotency-Key': 'fake-adjust'})
        assert fake_adjust.status_code == 202
        fake_status = wait_terminal(client, fake_adjust.json()['run_id'])
        assert fake_status['state'] == 'needs_input' and fake_status['result_id'] == ''
        assert calls['diagnosis'] == 0 and calls['planner'] == 0

        # 使用真实确认卷 trigger_id 触发 adjust -> 70->60 修订后产生 candidate。
        real_adjust = client.post('/api/v1/runs', json={'kind': 'adjust', 'concept': 'K06', 'trigger_id': confirm_paper['id']},
                                  headers={'Idempotency-Key': 'real-adjust'})
        assert real_adjust.status_code == 202
        status_data = wait_terminal(client, real_adjust.json()['run_id'])
        assert status_data['state'] == 'ready'
        plan_id = status_data['result_id']
        assert plan_id.startswith('plan_')
        assert calls['planner'] == 2 and calls['semantic'] == 1
        assert any(e['revision'] == 1 for e in status_data['events'])

        # 尚未采纳时旧 active 仍生效，新版本为 candidate。
        assert client.get('/api/v1/home').json()['active_id'] == old_plan
        comp = client.get(f'/api/v1/plans/{plan_id}').json()
        assert comp['current']['id'] == old_plan and comp['proposal']['status'] == 'candidate'
        assert comp['proposal']['days'][0]['tasks'][0]['minutes'] == 60

        # 用户采纳后才切换 active。
        assert accept(client, plan_id).json()['active_id'] == plan_id
        assert client.get('/api/v1/home').json()['active_id'] == plan_id


def test_retest_resume_and_basic_trusted_branches(tmp_path):
    database = Database(tmp_path / 'retest.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=4, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context, task_id='branch_task', concept='K06')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        old_plan = candidate(database, body('base_plan', 20))
        accept(client, old_plan)

        # 复测答对 -> resume
        retest_ok = paper(client, 'retest', 'K06')
        assert answer(client, retest_ok, 'B').json()['next'] == 'resume'
        r1 = client.post('/api/v1/runs', json={'kind': 'resume', 'concept': 'K06', 'trigger_id': retest_ok['id']},
                         headers={'Idempotency-Key': 'run-resume'})
        s1 = wait_terminal(client, r1.json()['run_id'])
        assert s1['state'] == 'ready' and s1['result_id'].startswith('plan_')

        # 拒绝 resume 候选后原计划仍生效
        dec = client.post(f"/api/v1/plans/{s1['result_id']}/decision", json={'action': 'decline'},
                          headers={'Idempotency-Key': 'decline-resume'})
        assert dec.status_code == 200 and dec.json()['active_id'] == old_plan

        # 复测答错 -> basic
        retest_bad = paper(client, 'retest', 'K06')
        assert answer(client, retest_bad, 'A').json()['next'] == 'basic'
        r2 = client.post('/api/v1/runs', json={'kind': 'basic', 'concept': 'K06', 'trigger_id': retest_bad['id']},
                         headers={'Idempotency-Key': 'run-basic'})
        s2 = wait_terminal(client, r2.json()['run_id'])
        assert s2['state'] == 'ready' and s2['result_id'].startswith('plan_')
        assert client.get('/api/v1/home').json()['active_id'] == old_plan


def test_revision_exhausted_records_events_and_keeps_active(tmp_path):
    """覆盖 T09 持久化：两次不合格后停止，仅一次返工，事件可查且保留原 active 计划。"""
    database = Database(tmp_path / 't09.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, calls = make_factory(context, minutes_seq=(70, 70), task_id='too_long', concept='K30')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        old_plan = candidate(database, body('keep_t09', 20))
        accept(client, old_plan)
        r = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 't09-exhaust'})
        status_data = wait_terminal(client, r.json()['run_id'])
        assert status_data['state'] == 'failed' and status_data['result_id'] == ''
        assert [e['agent'] for e in status_data['events']].count('reviewer') == 2
        assert calls['planner'] == 2 and calls['semantic'] == 0
        assert client.get('/api/v1/home').json()['active_id'] == old_plan
        with database.transaction() as db:
            assert db.execute('SELECT revision FROM run WHERE id=?', (r.json()['run_id'],)).fetchone()[0] == 1
            assert db.execute('SELECT count(*) FROM plan WHERE run_id=?', (r.json()['run_id'],)).fetchone()[0] == 0


def test_180s_default_deadline_and_queue_timeout_from_enqueue(tmp_path):
    database = Database(tmp_path / 'qtimeout.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    seed_index_and_chunk(database, vector_root)

    current = [datetime(2026, 12, 26, 12, 0, 0, tzinfo=timezone.utc)]
    service = RunService(database, vector_root, timeout_seconds=180.0, clock=lambda: current[0])
    created = service.enqueue(RunInput(kind='plan', concept='K30', trigger_id=''), 'queue-180s')
    with database.transaction() as db:
        row = db.execute('SELECT started,snapshot FROM run WHERE id=?', (created.run_id,)).fetchone()
        ctx = parse(RunContext, row['snapshot'])
        assert datetime.fromisoformat(ctx.deadline) - datetime.fromisoformat(row['started']) == timedelta(seconds=180)

    # 入队 181 秒后仍未领取 -> 直接过期为 timeout，绝不进入模型执行。
    current[0] = current[0] + timedelta(seconds=181)
    assert service.claim_next() is None
    status_data = service.get(created.run_id)
    assert status_data.state == 'timeout' and status_data.result_id == ''
    assert status_data.events[-1].status == 'timeout'


def test_execution_timeout_discards_late_result_preserves_score_and_active_plan(tmp_path):
    """覆盖 T10：成绩先提交、模型执行超时不回滚成绩、迟到结果丢弃、不阻塞写锁、重试后计分仍一次。"""
    database = Database(tmp_path / 'exec_timeout.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    seed_questions(database, count=4, main='K06', verified=True)
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)

    started = threading.Event()
    release = threading.Event()
    factory, _ = make_factory(context, started_event=started, release_event=release, task_id='late_task', concept='K06')
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory, timeout_seconds=0.15)) as client:
        old_plan = candidate(database, body('keep_old', 20))
        accept(client, old_plan)

        p = paper(client, 'practice', 'K06')
        ans_key = 't10-ans-key'
        first_ans = client.post(f"/api/v1/papers/{p['id']}/answers", json={'qid': p['items'][0]['id'], 'choice': 'B'},
                                headers={'Idempotency-Key': ans_key})
        assert first_ans.status_code == 200 and first_ans.json()['counted'] is True

        r = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 'slow-run-1'})
        assert r.status_code == 202
        run_id = r.json()['run_id']
        assert started.wait(timeout=2.0)

        # 模型阻塞期间写锁未持有：重放答卷立即成功且不重复计分。
        replay_ans = client.post(f"/api/v1/papers/{p['id']}/answers", json={'qid': p['items'][0]['id'], 'choice': 'B'},
                                 headers={'Idempotency-Key': ans_key})
        assert replay_ans.status_code == 200

        status_data = wait_terminal(client, run_id, timeout=3.0)
        assert status_data['state'] == 'timeout' and status_data['result_id'] == ''
        release.set()
        time.sleep(0.15)

        after_late = client.get(f'/api/v1/runs/{run_id}').json()
        assert after_late['state'] == 'timeout' and after_late['result_id'] == ''
        assert client.get('/api/v1/home').json()['active_id'] == old_plan
        with database.transaction() as db:
            assert db.execute('SELECT count(*) FROM attempt').fetchone()[0] == 1
            assert db.execute('SELECT count(*) FROM plan WHERE run_id=?', (run_id,)).fetchone()[0] == 0
            assert db.execute('SELECT count(*) FROM lesson WHERE run_id=?', (run_id,)).fetchone()[0] == 0

    # 直接以迟到的 draft_ready 结果调用 commit_workflow_result，仍必须被终态保护丢弃。
    service = RunService(database, vector_root)
    with database.transaction() as db:
        row = db.execute('SELECT base_rev,snapshot FROM run WHERE id=?', (run_id,)).fetchone()
        ctx = parse(RunContext, row['snapshot'])
    snap = Snapshot(run_id=run_id, base_rev=row['base_rev'], context=ctx)
    outcome = service.commit_workflow_result(
        snap,
        {'status': 'draft_ready', 'revision': 0, 'plan': body('late_injected', 20).model_dump(), 'events': []},
        traces={},
        captured_contexts=[context],
        usage_records=[],
        deadline_dt=datetime.now(timezone.utc) + timedelta(seconds=60),
    )
    assert outcome == 'discarded'
    assert service.get(run_id).state == 'timeout'


def test_restart_marks_unfinished_runs_interrupted_without_silent_retry(tmp_path):
    database = Database(tmp_path / 'restart.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    started = threading.Event()
    release = threading.Event()
    factory1, _ = make_factory(context, started_event=started, release_event=release)
    with TestClient(create_app(settings, runner_factory=factory1, timeout_seconds=30.0)) as client1:
        r_run = client1.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                             headers={'Idempotency-Key': 'running-before-restart'})
        assert r_run.status_code == 202
        running_id = r_run.json()['run_id']
        assert started.wait(timeout=2.0)

        r_queued = client1.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                                headers={'Idempotency-Key': 'queued-before-restart'})
        assert r_queued.status_code == 202
        queued_id = r_queued.json()['run_id']
    release.set()

    # 新进程启动：必须将未完成任务标为 interrupted，且零静默重跑。
    factory2, calls2 = make_factory(context)
    with TestClient(create_app(settings, runner_factory=factory2)) as client2:
        for rid in (running_id, queued_id):
            data = client2.get(f'/api/v1/runs/{rid}').json()
            assert data['state'] == 'interrupted' and data['result_id'] == ''
            assert data['events'][-1]['status'] == 'interrupted'
        time.sleep(0.15)
        assert calls2 == {'diagnosis': 0, 'planner': 0, 'tutor': 0, 'semantic': 0}


def test_stale_profile_during_execution_rolls_back_publish_and_keeps_active(tmp_path):
    """语义评审通过后、最终事务发布前若档案发生变化，发布回滚且旧 active 保留。"""
    database = Database(tmp_path / 'cas_race.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    old_plan = candidate(database, body('active_before_race', 20))
    PlanService(database).decide(old_plan, DecisionInput(action='accept'), 'accept-old')

    def mutate_profile_after_review():
        ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=30))

    factory, _ = make_factory(context, task_id='stale_candidate', concept='K30', on_before_return=mutate_profile_after_review)
    with TestClient(create_app(settings, runner_factory=factory)) as client:
        resp = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                           headers={'Idempotency-Key': 'race-run'})
        assert resp.status_code == 202
        run_id = resp.json()['run_id']
        status_data = wait_terminal(client, run_id)
        assert status_data['state'] == 'failed' and status_data['result_id'] == ''
        assert any('STALE_PLAN' in e['reason'] for e in status_data['events'])
        assert client.get('/api/v1/home').json()['active_id'] == old_plan
        with database.transaction() as db:
            assert db.execute('SELECT count(*) FROM plan WHERE run_id=?', (run_id,)).fetchone()[0] == 0
            assert db.execute('SELECT count(*) FROM lesson WHERE run_id=?', (run_id,)).fetchone()[0] == 0
            assert db.execute('SELECT count(*) FROM citation').fetchone()[0] == 0


def test_stale_parent_rolls_back_publish_even_without_profile_change(tmp_path):
    """父 active 计划在发布前发生漂移时拒绝发布并回滚，保留新 active。"""
    database = Database(tmp_path / 'parent_race.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    old_plan = candidate(database, body('parent_old', 20))
    PlanService(database).decide(old_plan, DecisionInput(action='accept'), 'accept-p-old')
    other_plan = candidate(database, body('parent_other', 25))

    def flip_active_without_changing_rev():
        # 隔离模拟 active 父版本直接变化（不依赖 profile.rev 变化），验证发布前独立 parent 校验。
        with database.transaction(write=True) as db:
            db.execute("UPDATE plan SET status='retired' WHERE id=?", (old_plan,))
            db.execute("UPDATE plan SET status='active' WHERE id=?", (other_plan,))

    factory, _ = make_factory(context, task_id='parent_new', concept='K30', on_before_return=flip_active_without_changing_rev)
    with TestClient(create_app(settings, runner_factory=factory)) as client:
        resp = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                           headers={'Idempotency-Key': 'parent-race-run'})
        status_data = wait_terminal(client, resp.json()['run_id'])
        assert status_data['state'] == 'failed' and status_data['result_id'] == ''
        assert any('STALE_PARENT' in e['reason'] for e in status_data['events'])
        assert client.get('/api/v1/home').json()['active_id'] == other_plan
        with database.transaction() as db:
            assert db.execute('SELECT count(*) FROM plan WHERE run_id=?', (resp.json()['run_id'],)).fetchone()[0] == 0
            assert db.execute('SELECT count(*) FROM lesson WHERE run_id=?', (resp.json()['run_id'],)).fetchone()[0] == 0


def test_default_app_blocks_unauthorized_paid_calls_without_network(tmp_path):
    """未授权付费调用时，默认 create_app 必须在发请求前安全失败，零网络调用。"""
    database = Database(tmp_path / 'no_paid.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    seed_index_and_chunk(database, vector_root)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings)) as client:
        resp = client.post('/api/v1/runs', json={'kind': 'plan', 'concept': 'K30', 'trigger_id': ''},
                           headers={'Idempotency-Key': 'unauth-paid'})
        assert resp.status_code == 202
        status_data = wait_terminal(client, resp.json()['run_id'])
        assert status_data['state'] == 'failed' and status_data['result_id'] == ''
        assert any('PAID_CALL_NOT_AUTHORIZED' in e['reason'] for e in status_data['events'])


def test_lesson_integrity_rejects_missing_citation_row(tmp_path):
    database = Database(tmp_path / 'lesson_check.sqlite3')
    database.initialize()
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))
    vector_root = tmp_path / 'vectors'
    context = seed_index_and_chunk(database, vector_root)
    factory, _ = make_factory(context)
    settings = Settings(_env_file=None, database_path=database.path, vector_store_path=vector_root)

    with TestClient(create_app(settings, runner_factory=factory)) as client:
        r = client.post('/api/v1/runs', json={'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''},
                        headers={'Idempotency-Key': 'lesson-integrity'})
        status_data = wait_terminal(client, r.json()['run_id'])
        lesson_id = status_data['result_id']
        assert LessonService(database).get(lesson_id).concept == 'K30'
        with database.transaction(write=True) as db:
            db.execute('DELETE FROM citation WHERE lesson_id=?', (lesson_id,))
        corrupted = client.get(f'/api/v1/lessons/{lesson_id}')
        assert corrupted.status_code == 503 and corrupted.json()['code'] == 'INVALID_STORED_DOCUMENT'
