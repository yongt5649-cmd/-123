"""只覆盖本阶段关键边界，不等价于 SRS T01–T10。"""
from pathlib import Path

from fastapi import Query
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

from app.core.settings import PROJECT_ROOT, Settings
from app.main import create_app


def make_settings(tmp_path: Path) -> Settings:
    return Settings(_env_file=None, database_path=tmp_path / 'not_created.sqlite3')


def test_health_without_key_has_live_time_and_no_database_side_effect(tmp_path):
    app = create_app(make_settings(tmp_path))
    with TestClient(app) as client:
        first = client.get('/api/v1/health')
        second = client.get('/api/v1/health')
    assert first.status_code == 200
    assert first.headers['cache-control'] == 'no-store'
    assert second.json()['uptime_seconds'] >= first.json()['uptime_seconds']
    assert first.json()['checks'] == {'api': 'available', 'database': 'not_initialized', 'model': 'not_enabled'}
    assert not (tmp_path / 'not_created.sqlite3').exists()


def test_cors_allows_only_configured_origin(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        allowed = client.options('/api/v1/health', headers={
            'Origin': 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'GET'})
        denied = client.options('/api/v1/health', headers={
            'Origin': 'https://untrusted.example', 'Access-Control-Request-Method': 'GET'})
    assert allowed.headers['access-control-allow-origin'] == 'http://127.0.0.1:5173'
    assert denied.status_code == 400
    assert 'access-control-allow-origin' not in denied.headers
    assert denied.json() == {'code': 'CORS_NOT_ALLOWED', 'message': '请求的来源、方法或请求头未获允许。', 'retryable': False}


def test_error_protocol_does_not_echo_input_or_exception(tmp_path):
    app = create_app(make_settings(tmp_path))

    @app.get('/test/validate')
    def validate(number: int = Query()):
        return number

    @app.get('/test/fail')
    def fail():
        raise RuntimeError('sensitive-value-must-not-appear')

    with TestClient(app, raise_server_exceptions=False) as client:
        results = [client.get('/missing'), client.post('/api/v1/health'),
                   client.get('/test/validate?number=sensitive-value-must-not-appear'), client.get('/test/fail')]
    assert [r.status_code for r in results] == [404, 405, 422, 500]
    for response in results:
        assert set(response.json()) == {'code', 'message', 'retryable'}
        assert 'sensitive-value-must-not-appear' not in response.text


def test_dotenv_utf8_secret_redaction_and_environment_precedence(tmp_path, monkeypatch):
    path = tmp_path / '.env'
    path.write_text('APP_PORT=8123\nDEEPSEEK_API_KEY=test-private-value\nDEEPSEEK_MODEL=中文测试\n', encoding='utf-8')
    monkeypatch.setenv('APP_PORT', '8124')
    settings = Settings(_env_file=path)
    assert settings.app_port == 8124
    assert settings.deepseek_model == '中文测试'
    assert settings.deepseek_api_key.get_secret_value() == 'test-private-value'
    assert 'test-private-value' not in repr(settings)


def test_relative_paths_do_not_follow_cwd_and_bad_settings_are_rejected(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    settings = Settings(_env_file=None, database_path='data/database/local.sqlite3')
    assert settings.database_path == PROJECT_ROOT / 'data/database/local.sqlite3'
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_host='0.0.0.0')
    with pytest.raises(ValidationError):
        Settings(_env_file=None, frontend_origin='https://external.example')


def test_openapi_documents_health_and_uniform_validation_error(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        document = client.get('/api/v1/openapi.json').json()
        assert client.get('/api/v1/docs').status_code == 200
    assert '/api/v1/health' in document['paths']
    assert document['paths']['/api/v1/health']['get']['responses']['422']['content']['application/json']['schema']['$ref'].endswith('/ErrorResponse')
