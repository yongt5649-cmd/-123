"""题目版本不可原地修改；核验记录保存在payload，试卷保存完整快照。"""
import sqlite3

from app.core.errors import AppError
from app.repositories.common import dump, parse, require_concept
from app.schemas.business import QuestionRecord, QuestionSnapshot, StoredQuestion


def seen_question_ids(db: sqlite3.Connection) -> set[str]:
    from app.schemas.business import PaperDocument
    return {q.id for row in db.execute('SELECT items FROM paper')
            for q in parse(PaperDocument, row['items']).items}


def import_questions(db: sqlite3.Connection, records: list[QuestionRecord], *, allow_verified: bool = False) -> dict:
    if len({record.id for record in records}) != len(records):
        raise AppError(422, 'DUPLICATE_QUESTION_ID', '题库文件含重复ID。')
    inserted, unchanged = 0, 0
    for record in records:
        require_concept(db, record.main)
        if record.verified and not allow_verified:
            raise AppError(422, 'REVIEW_ACK_REQUIRED', '导入核验题需要明确确认人工审核记录。')
        payload = StoredQuestion(**record.payload.model_dump(), review=record.review)
        serialized = dump(payload)
        existing = db.execute('SELECT main,payload,verified FROM question WHERE id=?', (record.id,)).fetchone()
        if existing:
            if (existing['main'], dump(parse(StoredQuestion, existing['payload'])), bool(existing['verified'])) != (record.main, serialized, record.verified):
                raise AppError(409, 'QUESTION_IMMUTABLE', '已有题目ID内容不同，请使用新版本ID。')
            unchanged += 1
        else:
            db.execute('INSERT INTO question(id,main,payload,verified) VALUES(?,?,?,?)',
                       (record.id, record.main, serialized, int(record.verified)))
            inserted += 1
    return {'inserted': inserted, 'unchanged': unchanged}


def snapshot(row: sqlite3.Row) -> QuestionSnapshot:
    payload = parse(StoredQuestion, row['payload'])
    if row['verified'] and payload.review is None:
        raise AppError(503, 'MISSING_REVIEW', '核验题缺少审核记录，暂停正式计分。')
    return QuestionSnapshot(id=row['id'], main=row['main'], verified=bool(row['verified']), payload=payload)
