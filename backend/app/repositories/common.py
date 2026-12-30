"""所有SQL参数化；请求回执与业务写入由调用方置于同一个事务。"""
from datetime import datetime, timezone
import hashlib
import json
import sqlite3
from typing import TypeVar
from uuid import uuid4

from pydantic import BaseModel, ValidationError

from app.core.errors import AppError

T = TypeVar('T', bound=BaseModel)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def identifier(prefix: str) -> str:
    return f'{prefix}_{uuid4().hex}'


def dump(value) -> str:
    if isinstance(value, BaseModel):
        value = value.model_dump(mode='json')
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def parse(model: type[T], value: str) -> T:
    try:
        return model.model_validate_json(value)
    except (ValidationError, ValueError):
        raise AppError(503, 'INVALID_STORED_DOCUMENT', '数据库中的JSON版本或内容无效，操作已停止。') from None


def require_profile(db: sqlite3.Connection) -> sqlite3.Row:
    row = db.execute('SELECT * FROM profile WHERE id=1').fetchone()
    if row is None:
        raise AppError(409, 'PROFILE_REQUIRED', '请先保存学习目标与每日预算。')
    return row


def require_concept(db: sqlite3.Connection, concept: str) -> None:
    if db.execute('SELECT 1 FROM concept WHERE id=?', (concept,)).fetchone() is None:
        raise AppError(422, 'UNKNOWN_CONCEPT', '知识点不存在。')


class Receipt:
    def __init__(self, db: sqlite3.Connection, key: str, method: str, path: str, body: dict):
        self.db, self.key = db, key
        self.digest = hashlib.sha256(dump({'method': method, 'path': path, 'body': body}).encode('utf-8')).hexdigest()

    def replay(self) -> dict | None:
        row = self.db.execute('SELECT digest,response FROM receipt WHERE request_key=?', (self.key,)).fetchone()
        if row is None:
            return None
        if row['digest'] != self.digest:
            raise AppError(409, 'IDEMPOTENCY_CONFLICT', '该请求键已经用于不同路径或内容，请勿改动后重发。')
        value = json.loads(row['response'])
        return value['body']

    def save(self, response: BaseModel, status: int = 200) -> None:
        self.db.execute('INSERT INTO receipt(request_key,digest,response) VALUES(?,?,?)',
                        (self.key, self.digest, dump({'status': status, 'body': response.model_dump(mode='json')})))
