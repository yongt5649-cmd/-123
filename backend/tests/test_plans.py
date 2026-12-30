from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from app.core.errors import AppError
from app.repositories.common import dump, parse
from app.schemas.business import DecisionInput, PlanBody, PlanDay, ProfileInput, RunContext, Task
from app.services.plans import PlanService
from app.services.profile import ProfileService
from conftest import candidate


def body(task_id='t1', minutes=40, *, concept='K06', day=1) -> PlanBody:
    return PlanBody(reason='隔离测试计划，不是模型生成结果',
                    days=[PlanDay(day=day, tasks=[Task(id=task_id, concept=concept, minutes=minutes, criterion='测试完成标准')])])


def accept(client, plan_id, key=None):
    return client.post(f'/api/v1/plans/{plan_id}/decision', json={'action': 'accept'},
                       headers={'Idempotency-Key': key or uuid4().hex})


def test_first_plan_only_activates_after_decision_and_replay_is_idempotent(client, database, profile):
    plan_id = candidate(database, body())
    comparison = client.get(f'/api/v1/plans/{plan_id}').json()
    assert comparison['current'] is None and comparison['proposal']['status'] == 'candidate'
    assert client.get('/api/v1/home').json()['active_id'] == ''
    assert accept(client, plan_id, key='accept').json()['active_id'] == plan_id
    assert accept(client, plan_id, key='accept').json()['active_id'] == plan_id
    assert accept(client, plan_id).status_code == 409
    with database.transaction() as db:
        assert db.execute('SELECT rev FROM profile').fetchone()[0] == 2
        assert db.execute("SELECT count(*) FROM plan WHERE status='active'").fetchone()[0] == 1


def test_decline_keeps_old_plan(client, database, profile):
    original = candidate(database, body())
    accept(client, original)
    new = candidate(database, body('t2', 30))
    result = client.post(f'/api/v1/plans/{new}/decision', json={'action': 'decline'}, headers={'Idempotency-Key': 'decline'})
    assert result.json()['active_id'] == original
    assert client.get(f'/api/v1/plans/{new}').json()['proposal']['status'] == 'declined'
    assert client.get('/api/v1/home').json()['active_id'] == original


def test_stale_profile_rejects_candidate_without_retiring_current(client, database, profile):
    original = candidate(database, body())
    accept(client, original)
    new = candidate(database, body('t2', 30))
    client.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 30})
    result = accept(client, new)
    assert result.status_code == 409 and result.json()['code'] == 'STALE_PLAN'
    assert client.get('/api/v1/home').json()['active_id'] == original
    assert client.get(f'/api/v1/plans/{new}').json()['proposal']['status'] == 'candidate'


def test_parent_cas_guard_even_if_profile_rev_was_not_changed(client, database, profile):
    original = candidate(database, body())
    accept(client, original)
    new = candidate(database, body('t2', 30))
    # 隔离注入父版本漂移，验证不能仅依赖rev。
    with database.transaction(write=True) as db:
        db.execute('UPDATE plan SET parent=NULL WHERE id=?', (new,))
    result = accept(client, new)
    assert result.status_code == 409 and result.json()['code'] == 'STALE_PARENT'
    assert client.get('/api/v1/home').json()['active_id'] == original


def test_concurrent_competing_candidates_have_one_winner(database, profile):
    first = candidate(database, body('a', 30))
    second = candidate(database, body('b', 30))
    def decide(plan):
        try:
            return PlanService(database).decide(plan, DecisionInput(action='accept'), uuid4().hex).active_id
        except AppError as error:
            return error.code
    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(decide, [first, second]))
    assert sum(value in (first, second) for value in results) == 1
    assert results.count('STALE_PLAN') == 1
    with database.transaction() as db:
        assert db.execute("SELECT count(*) FROM plan WHERE status='active'").fetchone()[0] == 1


def test_atomic_active_switch_rolls_back_if_receipt_fails(client, database, profile, monkeypatch):
    original = candidate(database, body())
    accept(client, original)
    new = candidate(database, body('t2', 30))
    from app.repositories.common import Receipt
    def fail(*_args, **_kwargs):
        raise AppError(503, 'INJECTED_FAILURE', '隔离故障注入')
    monkeypatch.setattr(Receipt, 'save', fail)
    assert accept(client, new).status_code == 503
    assert client.get('/api/v1/home').json()['active_id'] == original
    assert client.get(f'/api/v1/plans/{new}').json()['proposal']['status'] == 'candidate'


def test_budget_and_horizon_rejected_before_storing(database, profile):
    with pytest.raises(AppError, match='BUDGET_EXCEEDED'):
        candidate(database, body(minutes=70))
    with pytest.raises(AppError, match='PLAN_DAY_OUT_OF_RANGE'):
        candidate(database, body(day=4))
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM plan').fetchone()[0] == 0


def test_only_published_prerequisites_constrain_order(database, profile):
    with database.transaction(write=True) as db:
        db.execute("INSERT INTO edge VALUES('K06','K30','requires_before')")
        db.execute("INSERT INTO edge VALUES('K25','K30','related')")
    with pytest.raises(AppError, match='PREREQUISITE_NOT_SATISFIED'):
        candidate(database, body(concept='K30'))
    value = PlanBody(reason='测试先修顺序', days=[PlanDay(day=1, tasks=[
        Task(id='base', concept='K06', minutes=20, criterion='完成先修'),
        Task(id='goal', concept='K30', minutes=30, criterion='完成目标')])])
    assert candidate(database, value)


def test_completed_minutes_consumed_and_history_retained_on_replan(client, database, profile):
    original = candidate(database, body('done', 40))
    accept(client, original)
    assert client.put('/api/v1/tasks/done/completion', json={'done': True}).json() == {'done': True}
    with database.transaction() as db:
        rev = db.execute('SELECT rev FROM profile').fetchone()[0]
    assert client.put('/api/v1/tasks/done/completion', json={'done': True}).status_code == 200
    with database.transaction() as db:
        assert db.execute('SELECT rev FROM profile').fetchone()[0] == rev
    with pytest.raises(AppError, match='BUDGET_EXCEEDED'):
        candidate(database, body('new', 30))
    revised = candidate(database, body('new', 20))
    assert accept(client, revised).status_code == 200
    assert client.get('/api/v1/home').json()['completed'] == ['done']
    assert client.put('/api/v1/tasks/done/completion', json={'done': True}).status_code == 200
    with database.transaction() as db:
        assert db.execute('SELECT plan_id FROM progress WHERE task_id=\'done\'').fetchone()[0] == original


def test_budget_lower_than_already_used_stops_adding_today_but_keeps_history(client, database, profile):
    original = candidate(database, body('done', 40))
    accept(client, original)
    client.put('/api/v1/tasks/done/completion', json={'done': True})
    client.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 30})
    with pytest.raises(AppError, match='BUDGET_EXCEEDED'):
        candidate(database, body('today', 1))
    tomorrow = candidate(database, body('tomorrow', 20, day=2))
    assert accept(client, tomorrow).status_code == 200
    assert client.get('/api/v1/home').json()['completed'] == ['done']
    result = client.put('/api/v1/tasks/tomorrow/completion', json={'done': True})
    assert result.status_code == 409 and result.json()['code'] == 'DAILY_BUDGET_EXCEEDED'


def test_completed_task_id_cannot_be_redefined(client, database, profile):
    original = candidate(database, body('stable', 20))
    accept(client, original)
    client.put('/api/v1/tasks/stable/completion', json={'done': True})
    with pytest.raises(AppError, match='TASK_ID_REUSED'):
        candidate(database, body('stable', 10))


@pytest.mark.parametrize('done', [False, 1, 'true'])
def test_completion_only_accepts_json_true(client, database, profile, done):
    assert client.put('/api/v1/tasks/missing/completion', json={'done': done}).status_code == 422


def test_candidates_cannot_complete_and_deferred_not_counted(client, database, profile):
    value = body('active', 50)
    value.deferred = [Task(id='extra', concept='K06', minutes=20, criterion='选学：以后完成')]
    plan = candidate(database, value)
    assert client.put('/api/v1/tasks/active/completion', json={'done': True}).status_code == 404
    accept(client, plan)
    assert client.put('/api/v1/tasks/extra/completion', json={'done': True}).status_code == 404


def test_failed_run_never_overwrites_active_plan(client, database, profile):
    original = candidate(database, body())
    accept(client, original)
    pending = candidate(database, body('new', 20))
    with database.transaction(write=True) as db:
        db.execute("UPDATE run SET state='timeout' WHERE id=(SELECT run_id FROM plan WHERE id=?)", (pending,))
    assert accept(client, pending).json()['code'] == 'RUN_NOT_READY'
    assert client.get('/api/v1/home').json()['active_id'] == original
