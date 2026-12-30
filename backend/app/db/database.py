"""沿用原始15表；user_version记录版本，初始化与种子导入共用一个事务。"""
from contextlib import contextmanager
import csv
from functools import lru_cache
from pathlib import Path
import sqlite3

from app.core.errors import AppError
from app.core.settings import PROJECT_ROOT

BASE = PROJECT_ROOT / 'docs/03_design/attachments_v1/design'
SCHEMA_VERSION = 1
APPLICATION_ID = 0x44545452


@lru_cache
def expected_schema() -> dict:
    with sqlite3.connect(':memory:') as db:
        db.executescript((BASE / 'schema.sql').read_text(encoding='utf-8'))
        return {(row[0], row[1]): ' '.join(row[2].split()) for row in db.execute(
            "SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL")}


class Database:
    def __init__(self, path: Path):
        self.path = path.resolve()

    def _open(self, *, readonly: bool = False, create: bool = False) -> sqlite3.Connection:
        if not create and not self.path.is_file():
            raise AppError(503, 'DATABASE_NOT_INITIALIZED', '数据库尚未初始化，请先运行初始化脚本。')
        mode = 'rwc' if create else 'ro' if readonly else 'rw'
        db = sqlite3.connect(self.path.as_uri() + f'?mode={mode}', uri=True, timeout=5, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('PRAGMA busy_timeout=5000')
        return db

    @contextmanager
    def transaction(self, *, write: bool = False):
        db = self._open(readonly=not write)
        try:
            if (db.execute('PRAGMA user_version').fetchone()[0] != SCHEMA_VERSION
                    or db.execute('PRAGMA application_id').fetchone()[0] != APPLICATION_ID):
                raise AppError(503, 'SCHEMA_VERSION_MISMATCH', '数据库版本不兼容，请检查迁移记录。')
            db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def initialize(self) -> dict:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = self._open(create=True)
        try:
            db.execute('BEGIN IMMEDIATE')
            version = db.execute('PRAGMA user_version').fetchone()[0]
            objects = db.execute("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").fetchall()
            if version == 0 and not objects:
                statement = ''
                for line in (BASE / 'schema.sql').read_text(encoding='utf-8').splitlines(True):
                    statement += line
                    if sqlite3.complete_statement(statement):
                        sql = statement.strip()
                        if sql not in ('PRAGMA foreign_keys=ON;', 'BEGIN;', 'COMMIT;'):
                            db.execute(sql)
                        statement = ''
                if statement.strip():
                    raise RuntimeError('原始schema含未完成SQL')
                with (BASE / 'concepts.csv').open(encoding='utf-8-sig', newline='') as stream:
                    db.executemany('INSERT INTO concept(id,chapter,name) VALUES(:id,:chapter,:name)', csv.DictReader(stream))
                # 候选关系不自动成为正式先修约束；关系审核与发布属于4.3。
                db.execute(f'PRAGMA application_id={APPLICATION_ID}')
                db.execute(f'PRAGMA user_version={SCHEMA_VERSION}')
            elif version != SCHEMA_VERSION or db.execute('PRAGMA application_id').fetchone()[0] != APPLICATION_ID:
                raise AppError(503, 'UNMANAGED_DATABASE', '检测到未受管理或不同版本的数据库，不自动覆盖。')
            actual = {(r['type'], r['name']): ' '.join(r['sql'].split()) for r in db.execute(
                "SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL")}
            if actual != expected_schema():
                raise AppError(503, 'SCHEMA_DRIFT', '数据库结构与已确认基线不同，已停止初始化。')
            if db.execute('PRAGMA foreign_key_check').fetchall():
                raise AppError(503, 'DATABASE_INTEGRITY_ERROR', '数据库存在外键异常，已停止初始化。')
            result = {'schema_version': SCHEMA_VERSION,
                      'tables': sum(kind == 'table' for kind, _ in actual),
                      'concepts': db.execute('SELECT count(*) FROM concept').fetchone()[0],
                      'published_edges': db.execute('SELECT count(*) FROM edge').fetchone()[0]}
            db.commit()
            return result
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()
