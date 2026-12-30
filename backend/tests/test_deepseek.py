"""全为隔离协议响应，不代表真实DeepSeek调用或模型质量。"""
import json
import httpx
import pytest
from pydantic import SecretStr
from app.agents.deepseek import DeepSeekClient, GenerationError
from app.core.settings import Settings
from app.schemas.business import StrictModel


class Output(StrictModel):
    ok: bool


def settings(**values):
    return Settings(_env_file=None, deepseek_api_key=SecretStr('TEST_ONLY_SECRET'), deepseek_model='deepseek-flash', **values)


def response(content='{"ok":true}', finish='stop'):
    return {'choices': [{'finish_reason': finish, 'message': {'content': content, 'reasoning_content': 'NEVER_PERSIST'}}],
            'usage': {'prompt_tokens': 10, 'completion_tokens': 5, 'total_tokens': 15}}


def test_success_request_shape_and_no_hidden_content():
    requests = []
    def handler(request):
        requests.append(request)
        value = json.loads(request.content)
        assert value['thinking'] == {'type': 'disabled'}
        assert value['response_format'] == {'type': 'json_object'}
        assert 'json' in value['messages'][0]['content']
        return httpx.Response(200, json=response())
    result = DeepSeekClient(settings(), transport=httpx.MockTransport(handler)).generate('test', 'test', Output, allow_paid=True)
    assert result.data.ok and result.usage.total_tokens == 15 and len(requests) == 1
    assert 'NEVER_PERSIST' not in repr(result) and 'TEST_ONLY_SECRET' not in repr(result)


@pytest.mark.parametrize('content,finish,code', [(' ', 'stop', 'MODEL_EMPTY'), ('bad', 'stop', 'MODEL_JSON_INVALID'),
    ('[]', 'stop', 'MODEL_JSON_INVALID'), ('{"ok":1}', 'stop', 'MODEL_SCHEMA_INVALID'),
    ('{"ok":true}', 'length', 'MODEL_TRUNCATED'), ('{}', 'content_filter', 'MODEL_FINISH_INVALID')])
def test_content_failures_preserve_usage(content, finish, code):
    client = DeepSeekClient(settings(), transport=httpx.MockTransport(lambda r: httpx.Response(200, json=response(content, finish))))
    with pytest.raises(GenerationError, match=code) as error:
        client.generate('test', 'test', Output, allow_paid=True)
    assert error.value.usage.total_tokens == 15


@pytest.mark.parametrize('status,code,retryable', [(401,'MODEL_AUTH_ERROR',False),(402,'MODEL_BALANCE_ERROR',False),
    (429,'MODEL_RATE_LIMIT',True),(500,'MODEL_SERVER_ERROR',True),(302,'MODEL_HTTP_ERROR',False)])
def test_http_no_automatic_retries_or_redirects(status, code, retryable):
    calls = []
    def handler(request):
        calls.append(request)
        return httpx.Response(status, text='TEST_ONLY_SECRET', headers={'Location':'https://example.invalid'})
    with pytest.raises(GenerationError, match=code) as error:
        DeepSeekClient(settings(), transport=httpx.MockTransport(handler)).generate('t','t',Output,allow_paid=True)
    assert len(calls) == 1 and error.value.retryable is retryable
    assert 'TEST_ONLY_SECRET' not in str(error.value)


@pytest.mark.parametrize('exception,code', [(httpx.ReadTimeout('private'), 'MODEL_TIMEOUT'),
                                         (httpx.ConnectError('private'), 'MODEL_NETWORK_ERROR')])
def test_network_errors_are_sanitized(exception, code):
    def handler(request):
        raise exception
    with pytest.raises(GenerationError, match=code):
        DeepSeekClient(settings(), transport=httpx.MockTransport(handler)).generate('t','t',Output,allow_paid=True)


def test_authorization_configuration_and_endpoint_gate_precede_network():
    def forbidden(request):
        raise AssertionError('must not send')
    transport = httpx.MockTransport(forbidden)
    with pytest.raises(GenerationError, match='PAID_CALL_NOT_AUTHORIZED'):
        DeepSeekClient(settings(),transport=transport).generate('t','t',Output)
    with pytest.raises(GenerationError, match='MODEL_ENDPOINT_INVALID'):
        DeepSeekClient(settings(deepseek_base_url='https://example.invalid'),transport=transport).generate('t','t',Output,allow_paid=True)
    missing = settings().model_copy(update={'deepseek_api_key': SecretStr('')})
    with pytest.raises(GenerationError, match='MODEL_NOT_CONFIGURED'):
        DeepSeekClient(missing,transport=transport).generate('t','t',Output,allow_paid=True)


@pytest.mark.parametrize('body,code', [({},'MODEL_USAGE_INVALID'),
    ({'usage':{'prompt_tokens':True,'completion_tokens':1,'total_tokens':2}},'MODEL_USAGE_INVALID'),
    ({'usage':{'prompt_tokens':1,'completion_tokens':1,'total_tokens':2},'choices':[]},'MODEL_PROTOCOL_INVALID')])
def test_bad_protocol(body,code):
    with pytest.raises(GenerationError,match=code):
        DeepSeekClient(settings(),transport=httpx.MockTransport(lambda r:httpx.Response(200,json=body))).generate('t','t',Output,allow_paid=True)
