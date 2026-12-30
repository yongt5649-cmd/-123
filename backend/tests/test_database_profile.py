from concurrent.futures import ThreadPoolExecutor
import sqlite3

import pytest

from app.core.errors import AppError
from app.db.database import Database
from app.repositories.questions import import_questions
from app.schemas.business import ProfileInput
from app.services.profile import ProfileService
from conftest import question


def test_initialization_is_repeatable_and_keeps_baseline_schema(database):
    assert database.initialize() == {'schema_version': 1, 'tables': 15, 'concepts': 42, 'published_edges': 0}
    with database.transaction() as db:
        assert db.execute('PRAGMA foreign_keys').fetchone()[0] == 1
        assert len(db.execute("SELECT * FROM sqlite_master WHERE type='trigger'").fetchall()) == 2
        assert db.execute('PRAGMA foreign_key_check').fetchall() == []


def test_initialization_serializes_concurrent_calls(database):
    with ThreadPoolExecutor(max_workers=3) as executor:
        results = list(executor.map(lambda _: database.initialize(), range(3)))
    assert all(r['concepts'] == 42 for r in results)


@pytest.mark.parametrize('version', [0, 999])
def test_unknown_and_future_database_are_not_overwritten(tmp_path, version):
    path = tmp_path / 'unmanaged.sqlite3'
    with sqlite3.connect(path) as db:
        db.execute('CREATE TABLE personal(value TEXT)')
        db.execute("INSERT INTO personal VALUES('preserved')")
        db.execute(f'PRAGMA user_version={version}')
    with pytest.raises(AppError):
        Database(path).initialize()
    with sqlite3.connect(path) as db:
        assert db.execute('SELECT value FROM personal').fetchone()[0] == 'preserved'


def test_schema_drift_is_detected(database):
    with database.transaction(write=True) as db:
        db.execute('DROP TRIGGER immutable')
    with pytest.raises(AppError, match='SCHEMA_DRIFT'):
        database.initialize()


def test_foreign_keys_unique_and_transaction_rollback(database):
    with pytest.raises(sqlite3.IntegrityError):
        with database.transaction(write=True) as db:
            db.execute("INSERT INTO profile VALUES(1,'K30',1,60,1)")
            db.execute("INSERT INTO edge VALUES('missing','K30','related')")
    assert ProfileService(database).home().profile is None
    with pytest.raises(sqlite3.IntegrityError):
        with database.transaction(write=True) as db:
            db.execute("INSERT INTO profile VALUES(1,'K30',1,0,1)")


@pytest.mark.parametrize('minutes', [0, -1, 1.5, True, '60'])
def test_strict_positive_integer_profile(client, minutes):
    response = client.put('/api/v1/profile', json={'goal': 'K30', 'days': 1, 'minutes': minutes})
    assert response.status_code == 422
    assert set(response.json()) == {'code', 'message', 'retryable'}


def test_profile_idempotent_values_and_persistence(database, client):
    assert client.get('/api/v1/home').json()['profile'] is None
    value = {'goal': 'K30', 'days': 1, 'minutes': 60}
    assert client.put('/api/v1/profile', json=value).json() == {'rev': 1}
    assert client.put('/api/v1/profile', json=value).json() == {'rev': 1}
    assert client.put('/api/v1/profile', json=value | {'minutes': 30}).json() == {'rev': 2}
    reopened = ProfileService(Database(database.path)).home()
    assert reopened.profile.minutes == 30
    assert all(s.answered == s.hits == 0 and s.last_seen == '' for s in reopened.stats)
    assert client.put('/api/v1/profile', json=value | {'goal': 'missing'}).status_code == 422


def test_missing_database_is_503_without_creating_file(tmp_path):
    from fastapi.testclient import TestClient
    from app.core.settings import Settings
    from app.main import create_app
    path = tmp_path / 'absent.sqlite3'
    with TestClient(create_app(Settings(_env_file=None, database_path=path))) as client:
        assert client.get('/api/v1/home').status_code == 503
        assert client.get('/api/v1/health').status_code == 200
    assert not path.exists()


def test_question_import_idempotent_immutable_and_atomic(database):
    records = [question('q')]
    with database.transaction(write=True) as db:
        assert import_questions(db, records, allow_verified=True)['inserted'] == 1
        assert import_questions(db, records, allow_verified=True)['unchanged'] == 1
    changed = question('q').model_copy(update={'main': 'K07'})
    with pytest.raises(AppError, match='QUESTION_IMMUTABLE'):
        with database.transaction(write=True) as db:
            import_questions(db, [question('new'), changed], allow_verified=True)
    with database.transaction() as db:
        assert db.execute("SELECT 1 FROM question WHERE id='new'").fetchone() is None


def test_verified_import_requires_review_ack(database):
    with pytest.raises(AppError, match='REVIEW_ACK_REQUIRED'):
        with database.transaction(write=True) as db:
            import_questions(db, [question('q')])
