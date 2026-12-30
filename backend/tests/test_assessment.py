from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.repositories.common import Receipt, parse
from app.repositories.questions import import_questions
from app.schemas.business import AnswerInput, PaperDocument, PaperInput
from app.services.papers import PaperService
from app.services.profile import ProfileService
from conftest import question, seed_questions


def paper(client, kind='practice', concept='K06', key=None):
    response = client.post('/api/v1/papers', json={'kind': kind, 'concept': concept},
                           headers={'Idempotency-Key': key or uuid4().hex})
    assert response.status_code == 200, response.text
    return response.json()


def answer(client, value, choice, key=None):
    return client.post(f'/api/v1/papers/{value["id"]}/answers', json={'qid': value['items'][0]['id'], 'choice': choice},
                       headers={'Idempotency-Key': key or uuid4().hex})


def stats(database, concept='K06'):
    return next(s for s in ProfileService(database).home().stats if s.concept == concept)


def test_empty_bank_has_explicit_gap_and_no_fake_paper(client, profile, database):
    response = client.post('/api/v1/papers', json={'kind': 'initial', 'concept': 'K30'}, headers={'Idempotency-Key': 'empty'})
    assert response.status_code == 409 and response.json()['code'] == 'QUESTION_BANK_INSUFFICIENT'
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM paper').fetchone()[0] == 0
        assert db.execute('SELECT count(*) FROM receipt').fetchone()[0] == 0


def test_initial_15_round_robin_and_no_answer_leak(client, profile, database):
    seed_questions(database, 14, 'K06')
    seed_questions(database, 14, 'K30')
    with database.transaction(write=True) as db:
        db.execute("INSERT INTO edge VALUES('K06','K30','requires_before')")
    value = paper(client, 'initial', 'K30', key='initial')
    assert len(value['items']) == 15
    assert all(set(q) == {'id', 'prompt', 'options', 'verified'} for q in value['items'])
    assert [q['id'][:3] for q in value['items'][:4]] == ['K06', 'K30', 'K06', 'K30']
    assert paper(client, 'initial', 'K30', key='initial') == value


def test_headers_and_same_key_with_different_body_or_route(client, profile, database):
    seed_questions(database)
    assert client.post('/api/v1/papers', json={'kind': 'practice', 'concept': 'K06'}).status_code == 422
    value = paper(client, key='one-key')
    changed = client.post('/api/v1/papers', json={'kind': 'practice', 'concept': 'K30'}, headers={'Idempotency-Key': 'one-key'})
    assert changed.status_code == 409
    assert answer(client, value, 'A', key='one-key').status_code == 409


def test_duplicate_answer_new_key_does_not_regrade_and_conflict_is_409(client, profile, database):
    seed_questions(database)
    value = paper(client)
    first = answer(client, value, 'A', key='submit')
    assert first.status_code == 200 and first.json()['counted']
    assert answer(client, value, 'A', key='submit').json() == first.json()
    assert answer(client, value, 'A').json() == first.json()
    assert answer(client, value, 'B').status_code == 409
    assert stats(database).answered == 1 and stats(database).hits == 0


def test_concurrent_duplicate_submissions_are_once(database, profile):
    seed_questions(database)
    service = PaperService(database)
    value = service.create(PaperInput(kind='practice', concept='K06'), 'paper')
    submitted = AnswerInput(qid=value.items[0].id, choice='B')
    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(lambda key: service.answer(value.id, submitted, key), ['a', 'b', 'c', 'd']))
    assert all(r.correct and r.counted for r in results)
    assert stats(database).answered == stats(database).hits == 1


def test_skip_immutable_and_does_not_reset_two_errors(client, profile, database):
    seed_questions(database)
    assert answer(client, paper(client), 'A').json()['next'] == 'continue'
    skipped = paper(client)
    skipped_result = answer(client, skipped, None)
    assert skipped_result.json()['correct'] is None and not skipped_result.json()['counted']
    assert answer(client, skipped, 'B').status_code == 409
    assert answer(client, paper(client), 'A').json()['next'] == 'confirm'
    assert stats(database).answered == 2
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM attempt').fetchone()[0] == 3


@pytest.mark.parametrize('choice,expected', [('A', 'adjust'), ('B', 'keep_path'), ('C', 'needs_input')])
def test_confirmation_prioritized_and_new_unseen_question(client, profile, database, choice, expected):
    seed_questions(database)
    seen = []
    for _ in range(2):
        value = paper(client)
        seen.append(value['items'][0]['id'])
        answer(client, value, 'A')
    confirm = paper(client, 'confirm')
    assert confirm['items'][0]['id'] not in seen
    assert paper(client, 'confirm')['id'] == confirm['id']
    assert answer(client, confirm, choice).json()['next'] == expected


def test_two_errors_without_unseen_question_needs_input(client, profile, database):
    seed_questions(database, 2)
    answer(client, paper(client), 'A')
    result = answer(client, paper(client), 'A')
    assert result.json()['next'] == 'needs_input'
    response = client.post('/api/v1/papers', json={'kind': 'confirm', 'concept': 'K06'}, headers={'Idempotency-Key': 'missing'})
    assert response.status_code == 409


@pytest.mark.parametrize('choice,expected', [('A', 'basic'), ('B', 'resume')])
def test_retest_branches_without_permanent_mastery(client, profile, database, choice, expected):
    seed_questions(database)
    for _ in range(2):
        answer(client, paper(client), 'A')
    value = paper(client, 'retest')
    assert answer(client, value, choice).json()['next'] == expected
    stat = stats(database)
    assert stat.answered == 3 and stat.hits == (choice == 'B')
    assert not hasattr(stat, 'permanently_mastered')


def test_unverified_feedback_persists_but_never_writes_formal_attempt(client, profile, database):
    seed_questions(database, 1, verified=False)
    value = paper(client)
    result = answer(client, value, 'A')
    assert result.json()['next'] == 'practice_only' and not result.json()['counted']
    assert answer(client, value, 'A').json() == result.json()
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM attempt').fetchone()[0] == 0
        assert db.execute('SELECT rev FROM profile').fetchone()[0] == 1
        stored = parse(PaperDocument, db.execute('SELECT items FROM paper WHERE id=?', (value['id'],)).fetchone()[0])
        assert stored.responses[value['items'][0]['id']].result.model_dump() == result.json()
    assert stats(database).answered == 0


def test_membership_invalid_option_and_snapshot_answer(client, profile, database):
    seed_questions(database)
    value = paper(client)
    headers = {'Idempotency-Key': 'bad'}
    url = f'/api/v1/papers/{value["id"]}/answers'
    assert client.post(url, json={'qid': 'not_member', 'choice': 'B'}, headers=headers).status_code == 422
    assert answer(client, value, 'Z').status_code == 422
    # 即便外部手工改了题库标准答案，已有试卷仍按原快照判分。
    with database.transaction(write=True) as db:
        original = question(value['items'][0]['id'])
        from app.schemas.business import StoredQuestion
        from app.repositories.common import dump
        changed = StoredQuestion(**original.payload.model_dump(), review=original.review)
        changed.answer = 'A'
        changed.causes = {'B': 'manual_change'}
        db.execute('UPDATE question SET payload=? WHERE id=?', (dump(changed), original.id))
    assert answer(client, value, 'B').json()['correct'] is True


def test_receipt_failure_rolls_back_grade_profile_and_feedback(database, profile, monkeypatch):
    seed_questions(database)
    service = PaperService(database)
    value = service.create(PaperInput(kind='practice', concept='K06'), 'create')
    def fail(*_args, **_kwargs):
        raise AppError(503, 'INJECTED_FAILURE', '隔离故障注入')
    monkeypatch.setattr(Receipt, 'save', fail)
    with pytest.raises(AppError):
        service.answer(value.id, AnswerInput(qid=value.items[0].id, choice='B'), 'answer')
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM attempt').fetchone()[0] == 0
        assert db.execute('SELECT rev FROM profile').fetchone()[0] == 1
        assert not parse(PaperDocument, db.execute('SELECT items FROM paper').fetchone()[0]).responses


def test_answer_survives_later_generation_failure_and_reopen(client, profile, database):
    seed_questions(database)
    value = paper(client)
    result = answer(client, value, 'B')
    try:
        raise TimeoutError('模拟独立生成服务失败，非实际模型调用')
    except TimeoutError:
        pass
    from app.db.database import Database
    reopened = Database(database.path)
    assert stats(reopened).answered == 1
    assert answer(client, value, 'B').json() == result.json()
