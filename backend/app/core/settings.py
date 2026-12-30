"""从项目根 .env 加载配置；启动目录不影响数据路径。"""
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / '.env', env_file_encoding='utf-8',
        extra='ignore', case_sensitive=False, hide_input_in_errors=True,
    )

    app_host: Literal['127.0.0.1', 'localhost'] = '127.0.0.1'
    app_port: int = Field(default=8000, ge=1024, le=65535)
    frontend_origin: str = 'http://127.0.0.1:5173'
    database_path: Path = Path('data/database/deeptutor.sqlite3')
    vector_store_path: Path = Path('data/vector_store')
    deepseek_api_key: SecretStr = SecretStr('')
    deepseek_base_url: str = 'https://api.deepseek.com'
    deepseek_model: str = ''
    embedding_model: str = 'BAAI/bge-small-zh-v1.5'
    embedding_device: Literal['cpu', 'cuda'] = 'cpu'
    embedding_model_path: Path = Path('models/bge-small-zh-v1.5/7999e1d3359715c523056ef9478215996d62a620')
    run_timeout_seconds: int = Field(default=180, ge=1, le=1800)
    learning_timezone: str = 'Asia/Hong_Kong'

    @field_validator('learning_timezone')
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError('学习时区不是有效的IANA时区名称') from None
        return value

    @field_validator('frontend_origin')
    @classmethod
    def validate_origin(cls, value: str) -> str:
        origin = urlsplit(value)
        if (origin.scheme != 'http' or origin.hostname not in ('127.0.0.1', 'localhost')
                or origin.username or origin.password or origin.path not in ('', '/')
                or origin.query or origin.fragment):
            raise ValueError('仅允许本机 HTTP 前端 origin')
        return value.rstrip('/')

    @field_validator('database_path', 'vector_store_path', 'embedding_model_path')
    @classmethod
    def resolve_path(cls, value: Path) -> Path:
        return (PROJECT_ROOT / value).resolve()
