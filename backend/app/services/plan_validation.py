"""计划持久化前的确定性防线；图谱只读取已发布的edge。"""
from collections import defaultdict
from datetime import date, datetime, timedelta
import sqlite3
from zoneinfo import ZoneInfo

from app.core.errors import AppError
from app.repositories.common import now, parse, require_concept
from app.schemas.business import PlanBody, RunContext, Task


def tasks(body: PlanBody) -> list[Task]:
    return [task for day in body.days for task in day.tasks]


def local_date(timestamp: str, zone: str) -> date:
    return datetime.fromisoformat(timestamp).astimezone(ZoneInfo(zone)).date()


def completed(db: sqlite3.Connection) -> dict[str, tuple[Task, str]]:
    records = {}
    for row in db.execute('SELECT p.task_id,p.finished,v.body FROM progress p JOIN plan v ON v.id=p.plan_id'):
        body = parse(PlanBody, row['body'])
        task = next((t for t in tasks(body) if t.id == row['task_id']), None)
        if task is None:
            raise AppError(503, 'INVALID_PROGRESS', '历史完成记录无法定位原始任务，操作已停止。')
        records[task.id] = (task, row['finished'])
    return records


def used_minutes(records: dict, zone: str) -> dict[date, int]:
    result = defaultdict(int)
    for task, finished in records.values():
        result[local_date(finished, zone)] += task.minutes
    return result


def validate_plan(db: sqlite3.Connection, body: PlanBody, context: RunContext, zone: str) -> None:
    records = completed(db)
    used = used_minutes(records, zone)
    history = {}
    for row in db.execute('SELECT body FROM plan'):
        old = parse(PlanBody, row['body'])
        for task in tasks(old) + old.deferred:
            if task.id in history and history[task.id] != task:
                raise AppError(503, 'TASK_HISTORY_CONFLICT', '历史任务ID定义存在冲突。')
            history[task.id] = task
    for task in tasks(body) + body.deferred:
        require_concept(db, task.concept)
        if task.id in history and history[task.id] != task:
            raise AppError(409, 'TASK_ID_REUSED', '已有任务ID不能改写知识点、用时或完成标准。')
    start = date.fromisoformat(context.schedule_date)
    if start < local_date(now(), zone):
        raise AppError(409, 'STALE_SCHEDULE', '候选计划的起始日期已过期，请重新规划。')
    for day in body.days:
        if day.day > context.days:
            raise AppError(422, 'PLAN_DAY_OUT_OF_RANGE', '计划超过学习天数，请将多余任务顺延。')
        pending = sum(task.minutes for task in day.tasks if task.id not in records)
        available = max(0, context.minutes - used[start + timedelta(days=day.day - 1)])
        if pending > available:
            raise AppError(422, 'BUDGET_EXCEEDED', f'第{day.day}天待做任务超出剩余预算{pending - available}分钟。')
    # 最新有效核验记录仅作为当次先修检查依据，不写永久掌握标签。
    satisfied = {task.concept for task, _ in records.values()}
    for concept in db.execute('SELECT id FROM concept'):
        row = db.execute('SELECT a.correct FROM attempt a JOIN question q ON q.id=a.qid '
                         'WHERE q.main=? AND a.correct IS NOT NULL ORDER BY a.id DESC LIMIT 1', (concept['id'],)).fetchone()
        if row and row['correct'] == 1:
            satisfied.add(concept['id'])
    for task in tasks(body):
        if task.id in records:
            continue
        required = {r['src'] for r in db.execute("SELECT src FROM edge WHERE dst=? AND kind='requires_before'", (task.concept,))}
        if required - satisfied:
            raise AppError(422, 'PREREQUISITE_NOT_SATISFIED', '计划中必要的已发布前置知识尚未先行安排或通过检查。')
        satisfied.add(task.concept)
