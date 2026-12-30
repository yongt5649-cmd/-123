"""所有合成核验题/计划只写pytest临时库，不进入生产数据目录。"""
from datetime import datetime
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
import pytest

from app.core.settings import Settings
from app.db.database import Database
from app.main import create_app
from app.repositories.common import dump, now
from app.repositories.questions import import_questions
from app.schemas.business import (PlanBody, ProfileInput, QuestionPayload, QuestionRecord, Review, RunContext)
from app.services.plans import PlanService
from app.services.profile import ProfileService


@pytest.fixture
def database(tmp_path: Path):
    database = Database(tmp_path / 'test.sqlite3')
    database.initialize()
    return database


@pytest.fixture
def client(database):
    settings = Settings(_env_file=None, database_path=database.path)
    with TestClient(create_app(settings)) as client:
        yield client


@pytest.fixture
def profile(database):
    ProfileService(database).save(ProfileInput(goal='K30', days=3, minutes=60))


def question(qid: str, main='K06', *, verified=True, causes=None) -> QuestionRecord:
    return QuestionRecord(id=qid, main=main, verified=verified,
        payload=QuestionPayload(prompt=f'隔离测试题 {qid}', options={'A': '错误1', 'B': '正确', 'C': '错误2'},
            answer='B', causes=causes if causes is not None else {'A': 'missing_inner', 'C': 'other'},
            explanation='仅供隔离测试，不是正式人工核验题。'),
        review=Review(reviewer='SYNTHETIC_TEST_ONLY', reviewed_at='2026-12-26T00:00:00Z',
                      source='pytest fixture', note='模拟审核字段，不代表真实人工审核') if verified else None)


def seed_questions(database: Database, count=6, main='K06', *, verified=True):
    with database.transaction(write=True) as db:
        import_questions(db, [question(f'{main}_{i:02}', main, verified=verified) for i in range(count)], allow_verified=True)


def candidate(database: Database, body: PlanBody, *, state='ready') -> str:
    """仅模拟后续编排交付存储层；不创建Agent事件，不调用模型。"""
    run_id = uuid4().hex
    with database.transaction(write=True) as db:
        profile = db.execute('SELECT * FROM profile WHERE id=1').fetchone()
        context = RunContext(kind='plan', goal=profile['goal'], days=profile['days'], minutes=profile['minutes'],
                             schedule_date=datetime.now(ZoneInfo('Asia/Hong_Kong')).date().isoformat())
        db.execute('INSERT INTO run(id,request_key,base_rev,state,snapshot,revision,started) VALUES(?,?,?,?,?,0,?)',
                   (run_id, run_id, profile['rev'], state, dump(context), now()))
    return PlanService(database).store_candidate(run_id, body)
