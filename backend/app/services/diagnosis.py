"""确认/复测优先；无明确一致错因不直接判定需补习。"""
import sqlite3
from app.repositories.questions import seen_question_ids


def next_action(db: sqlite3.Connection, kind: str, main: str, correct: bool | None, cause: str,
                prior: list[sqlite3.Row], *, verified: bool) -> str:
    if not verified:
        return 'practice_only'
    if correct is None:
        return 'continue'
    if kind == 'retest':
        return 'resume' if correct else 'basic'
    if kind == 'confirm':
        if correct:
            return 'keep_path'
        return 'adjust' if prior and prior[0]['correct'] == 0 and cause and cause == prior[0]['cause'] else 'needs_input'
    if not correct and prior and prior[0]['correct'] == 0:
        # 两错只触发确认；没有未见核验题则明确待补测。
        seen = seen_question_ids(db)
        available = any(row['id'] not in seen for row in db.execute(
            'SELECT id FROM question WHERE main=? AND verified=1', (main,)))
        return 'confirm' if available else 'needs_input'
    return 'continue'
