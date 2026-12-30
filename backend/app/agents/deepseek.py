"""显式授权的一次JSON请求；不重试、不持有数据库连接、不记录原始响应。"""
from dataclasses import dataclass
import json
from time import monotonic
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.core.errors import AppError
from app.core.settings import Settings

T = TypeVar('T', bound=BaseModel)


@dataclass(frozen=True)
class Usage:
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    cache_hit_tokens: int | None = None
    cache_miss_tokens: int | None = None


class GenerationError(AppError):
    def __init__(self, code: str, *, retryable=False, usage: Usage | None = None):
        super().__init__(503, code, '生成未完成，请检查配置或按错误类型处理；系统未自动重试。', retryable)
        self.usage = usage


@dataclass(frozen=True)
class GenerationResult:
    data: BaseModel
    usage: Usage
    model: str
    elapsed_ms: int


def parse_usage(body: dict) -> Usage:
    value = body.get('usage')
    if not isinstance(value, dict):
        raise GenerationError('MODEL_USAGE_INVALID')
    names = ('prompt_tokens', 'completion_tokens', 'total_tokens')
    if any(type(value.get(k)) is not int or value[k] < 0 for k in names):
        raise GenerationError('MODEL_USAGE_INVALID')
    if value['total_tokens'] != value['prompt_tokens'] + value['completion_tokens']:
        raise GenerationError('MODEL_USAGE_INVALID')
    optional = [value.get('prompt_cache_hit_tokens'), value.get('prompt_cache_miss_tokens')]
    if any(v is not None and (type(v) is not int or v < 0) for v in optional):
        raise GenerationError('MODEL_USAGE_INVALID')
    return Usage(*(value[k] for k in names), *optional)


class DeepSeekClient:
    def __init__(self, settings: Settings, *, transport=None):
        self.settings, self.transport = settings, transport

    def generate(self, system: str, user: str, schema: type[T], *, allow_paid=False,
                 timeout_seconds: float = 30, max_tokens: int = 512) -> GenerationResult:
        # 测试也必须显式打开调用门槛；注入MockTransport不会被误当生产验证。
        if allow_paid is not True:
            raise GenerationError('PAID_CALL_NOT_AUTHORIZED')
        if not self.settings.deepseek_api_key.get_secret_value() or not self.settings.deepseek_model:
            raise GenerationError('MODEL_NOT_CONFIGURED')
        base = self.settings.deepseek_base_url.rstrip('/')
        if base not in ('https://api.deepseek.com', 'https://api.deepseek.com/v1'):
            raise GenerationError('MODEL_ENDPOINT_INVALID')
        if type(max_tokens) is not int or not 1 <= max_tokens <= 4096 or not 0 < timeout_seconds <= 180:
            raise GenerationError('MODEL_LIMIT_INVALID')
        payload = {'model': self.settings.deepseek_model, 'stream': False, 'max_tokens': max_tokens,
            'thinking': {'type': 'disabled'}, 'response_format': {'type': 'json_object'},
            'messages': [{'role': 'system', 'content': system + '\n只输出json对象，遵守此JSON Schema：'
                          + json.dumps(schema.model_json_schema(), ensure_ascii=False)},
                         {'role': 'user', 'content': user}]}
        start = monotonic()
        try:
            with httpx.Client(transport=self.transport, timeout=timeout_seconds, follow_redirects=False,
                              trust_env=False) as client:
                with client.stream('POST', base + '/chat/completions', json=payload,
                    headers={'Authorization': 'Bearer ' + self.settings.deepseek_api_key.get_secret_value()}) as response:
                    if response.status_code != 200:
                        code = {401: 'MODEL_AUTH_ERROR', 403: 'MODEL_AUTH_ERROR', 402: 'MODEL_BALANCE_ERROR',
                                429: 'MODEL_RATE_LIMIT'}.get(response.status_code,
                                'MODEL_SERVER_ERROR' if response.status_code >= 500 else 'MODEL_HTTP_ERROR')
                        raise GenerationError(code, retryable=response.status_code == 429 or response.status_code >= 500)
                    raw = bytearray()
                    for part in response.iter_bytes():
                        raw.extend(part)
                        if len(raw) > 1_000_000:
                            raise GenerationError('MODEL_RESPONSE_TOO_LARGE')
                        if monotonic() - start > timeout_seconds:
                            raise GenerationError('MODEL_TIMEOUT', retryable=True)
        except httpx.TimeoutException:
            raise GenerationError('MODEL_TIMEOUT', retryable=True) from None
        except httpx.RequestError:
            raise GenerationError('MODEL_NETWORK_ERROR', retryable=True) from None
        try:
            body = json.loads(raw)
            if not isinstance(body, dict):
                raise ValueError()
            usage = parse_usage(body)
            choice = body['choices'][0]
            finish = choice['finish_reason']
            if finish != 'stop':
                raise GenerationError('MODEL_TRUNCATED' if finish == 'length' else 'MODEL_FINISH_INVALID', usage=usage)
            content = choice['message']['content']
            if not isinstance(content, str) or not content.strip():
                raise GenerationError('MODEL_EMPTY', usage=usage)
            try:
                parsed = json.loads(content)
            except ValueError:
                raise GenerationError('MODEL_JSON_INVALID', usage=usage) from None
            if not isinstance(parsed, dict):
                raise GenerationError('MODEL_JSON_INVALID', usage=usage)
            try:
                data = schema.model_validate(parsed, strict=True)
            except ValidationError:
                raise GenerationError('MODEL_SCHEMA_INVALID', usage=usage) from None
            # reasoning_content从不返回、打印、存储或作为事件摘要。
            return GenerationResult(data, usage, self.settings.deepseek_model, round((monotonic()-start)*1000))
        except GenerationError:
            raise
        except (ValueError, KeyError, IndexError, TypeError):
            raise GenerationError('MODEL_PROTOCOL_INVALID') from None
