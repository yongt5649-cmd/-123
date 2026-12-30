import json
from pathlib import Path
import sqlite3
from uuid import uuid4

import pytest

from app.repositories.questions import import_questions
from app.schemas.business import PaperDocument
from app.repositories.common import parse
from conftest import candidate, question, seed_questions
from test_assessment import answer, paper
from test_plans import body

BASE = Path(__file__).resolve().parents[2] / 'docs/03_design/attachments_v1/design/openapi.json'


def assert_shape(value, schema):
    """对照原契约检查实际响应的字段/类型；不是完整JSON Schema验证器。"""
    if 'anyOf' in schema:
        alternatives = []
        for option in schema['anyOf']:
            try:
                assert_shape(value, option)
                alternatives.append(True)
            except AssertionError:
                pass
        assert alternatives
        return
    kind = schema.get('type')
    if isinstance(kind, list):
        assert value is None and 'null' in kind or any(type(value) is t for k, t in
            [('boolean', bool), ('integer', int), ('string', str)] if k in kind)
    elif kind == 'null':
        assert value is None
    elif kind == 'object':
        assert type(value) is dict
        assert set(schema.get('required', [])) <= set(value)
        if schema.get('additionalProperties') is False:
            assert set(value) <= set(schema['properties'])
        for key, item in value.items():
            if key in schema.get('properties', {}):
                assert_shape(item, schema['properties'][key])
    elif kind == 'array':
        assert type(value) is list
        for item in value:
            assert_shape(item, schema['items'])
    elif kind in ('string', 'integer', 'boolean'):
        assert type(value) is {'string': str, 'integer': int, 'boolean': bool}[kind]
    if 'minimum' in schema:
        assert value >= schema['minimum']


def test_all_seven_implemented_business_paths_match_original_response_contract(client, database, profile):
    contract = json.loads(BASE.read_text(encoding='utf-8'))
    seed_questions(database)
    plan = candidate(database, body('contract', 20))
    values = []
    values.append(('/profile', 'put', client.put('/api/v1/profile', json={'goal': 'K30', 'days': 3, 'minutes': 60})))
    values.append(('/home', 'get', client.get('/api/v1/home')))
    value = client.post('/api/v1/papers', json={'kind': 'practice', 'concept': 'K06'}, headers={'Idempotency-Key': 'p'})
    values.append(('/papers', 'post', value))
    values.append(('/papers/{id}/answers', 'post', answer(client, value.json(), 'B')))
    # 正式答题令旧候选过期，创建最新候选再测试版本协议。
    plan = candidate(database, body('contract', 20))
    values.append(('/plans/{id}', 'get', client.get(f'/api/v1/plans/{plan}')))
    values.append(('/plans/{id}/decision', 'post', client.post(f'/api/v1/plans/{plan}/decision',
        json={'action': 'accept'}, headers={'Idempotency-Key': 'accept'})))
    values.append(('/tasks/{id}/completion', 'put', client.put('/api/v1/tasks/contract/completion', json={'done': True})))
    for path, method, response in values:
        assert response.status_code == 200, response.text
        schema = contract['paths'][path][method]['responses']['200']['content']['application/json']['schema']
        assert_shape(response.json(), schema)


def test_unverified_insert_and_formal_update_are_rejected_by_original_triggers(client, database, profile):
    with database.transaction(write=True) as db:
        import_questions(db, [question('unverified', verified=False)])
        db.execute("INSERT INTO paper VALUES('raw','practice','{}','now')")
    with pytest.raises(sqlite3.IntegrityError, match='unverified'):
        with database.transaction(write=True) as db:
            db.execute("INSERT INTO attempt(paper_id,qid,choice,correct,submitted) VALUES('raw','unverified','A',0,'now')")
    # 删除隔离注入的无效JSON试卷，仅为继续本测试，不涉及生产数据。
    with database.transaction(write=True) as db:
        db.execute("DELETE FROM paper WHERE id='raw'")
    seed_questions(database, 1)
    answer(client, paper(client), 'A')
    with pytest.raises(sqlite3.IntegrityError, match='immutable'):
        with database.transaction(write=True) as db:
            db.execute('UPDATE attempt SET correct=1')


def test_unknown_error_cause_never_suggests_remediation(client, database, profile):
    with database.transaction(write=True) as db:
        import_questions(db, [question(f'unknown_{i}', causes={'A': '   '}) for i in range(4)], allow_verified=True)
    for _ in range(2):
        answer(client, paper(client), 'A')
    assert answer(client, paper(client, 'confirm'), 'A').json()['next'] == 'needs_input'


def test_huge_profile_value_is_validation_error_not_sql_overflow(client):
    result = client.put('/api/v1/profile', json={'goal': 'K30', 'days': 1, 'minutes': 2**80})
    assert result.status_code == 422
