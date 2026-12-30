"""候选存储与采纳是不同操作；只有采纳事务可以切换active。"""
from app.core.errors import AppError
from app.db.database import Database
from app.repositories.common import Receipt, dump, identifier, now, parse, require_profile
from app.schemas.business import (ActivePlan, CompletionResponse, DecisionInput, PlanBody,
                                  PlanComparison, PublicPlan, RunContext)
from app.services.plan_validation import completed, local_date, tasks, used_minutes, validate_plan


class PlanService:
    def __init__(self, database: Database, zone: str = 'Asia/Hong_Kong'):
        self.database, self.zone = database, zone

    @staticmethod
    def _active(db):
        return db.execute("SELECT * FROM plan WHERE status='active'").fetchone()

    @staticmethod
    def _public(row) -> PublicPlan:
        body = parse(PlanBody, row['body'])
        return PublicPlan(id=row['id'], status=row['status'], reason=body.reason, days=body.days, deferred=body.deferred)

    @staticmethod
    def _fresh(db, run, profile) -> RunContext:
        context = parse(RunContext, run['snapshot'])
        if run['base_rev'] != profile['rev'] or (context.goal, context.days, context.minutes) != (profile['goal'], profile['days'], profile['minutes']):
            raise AppError(409, 'STALE_PLAN', '学习档案或答题状态已变化，请基于最新信息重算。')
        return context

    def store_candidate(self, run_id: str, body: PlanBody) -> str:
        """供后续受信编排层调用；无公开任意计划写入API，也不伪造Agent记录。"""
        with self.database.transaction(write=True) as db:
            profile = require_profile(db)
            run = db.execute('SELECT * FROM run WHERE id=?', (run_id,)).fetchone()
            if run is None or run['state'] not in ('running', 'ready'):
                raise AppError(409, 'RUN_NOT_PUBLISHABLE', '任务状态不允许保存候选。')
            context = self._fresh(db, run, profile)
            if context.kind == 'lesson':
                raise AppError(409, 'RUN_KIND_MISMATCH', '讲义任务不能保存为学习计划。')
            existing = db.execute('SELECT id,body FROM plan WHERE run_id=?', (run_id,)).fetchone()
            if existing:
                if dump(parse(PlanBody, existing['body'])) != dump(body):
                    raise AppError(409, 'RUN_RESULT_IMMUTABLE', '任务已经保存不同结果，不能覆盖。')
                return existing['id']
            validate_plan(db, body, context, self.zone)
            active = self._active(db)
            plan_id = identifier('plan')
            db.execute('INSERT INTO plan(id,parent,run_id,status,body) VALUES(?,?,?,\'candidate\',?)',
                       (plan_id, active['id'] if active else None, run_id, dump(body)))
            return plan_id

    def get(self, plan_id: str) -> PlanComparison:
        with self.database.transaction() as db:
            proposal = db.execute('SELECT * FROM plan WHERE id=?', (plan_id,)).fetchone()
            if proposal is None:
                raise AppError(404, 'PLAN_NOT_FOUND', '计划版本不存在。')
            active = self._active(db)
            return PlanComparison(current=self._public(active) if active else None, proposal=self._public(proposal))

    def decide(self, plan_id: str, value: DecisionInput, key: str) -> ActivePlan:
        with self.database.transaction(write=True) as db:
            receipt = Receipt(db, key, 'POST', f'/plans/{plan_id}/decision', value.model_dump())
            cached = receipt.replay()
            if cached is not None:
                return ActivePlan.model_validate(cached)
            profile = require_profile(db)
            candidate = db.execute('SELECT * FROM plan WHERE id=?', (plan_id,)).fetchone()
            if candidate is None:
                raise AppError(404, 'PLAN_NOT_FOUND', '计划版本不存在。')
            if candidate['status'] != 'candidate':
                raise AppError(409, 'PLAN_ALREADY_DECIDED', '此版本已被处理，请查看当前计划。')
            active = self._active(db)
            active_id = active['id'] if active else ''
            if value.action == 'decline':
                db.execute("UPDATE plan SET status='declined' WHERE id=?", (plan_id,))
            else:
                run = db.execute('SELECT * FROM run WHERE id=?', (candidate['run_id'],)).fetchone()
                if run['state'] != 'ready':
                    raise AppError(409, 'RUN_NOT_READY', '生成任务尚未成功结束，不能采纳。')
                context = self._fresh(db, run, profile)
                if candidate['parent'] != (active['id'] if active else None):
                    raise AppError(409, 'STALE_PARENT', '当前生效版本已改变，请重新规划。')
                validate_plan(db, parse(PlanBody, candidate['body']), context, self.zone)
                if active:
                    db.execute("UPDATE plan SET status='retired' WHERE id=?", (active['id'],))
                db.execute("UPDATE plan SET status='active' WHERE id=?", (plan_id,))
                db.execute('UPDATE profile SET rev=rev+1 WHERE id=1')
                active_id = plan_id
            response = ActivePlan(active_id=active_id)
            receipt.save(response)
            return response

    def complete(self, task_id: str) -> CompletionResponse:
        with self.database.transaction(write=True) as db:
            profile = require_profile(db)
            records = completed(db)
            if task_id in records:
                return CompletionResponse(done=True)
            active = self._active(db)
            body = parse(PlanBody, active['body']) if active else None
            task = next((t for t in tasks(body) if t.id == task_id), None) if body else None
            if task is None:
                raise AppError(404, 'ACTIVE_TASK_NOT_FOUND', '当前生效计划中没有此必做任务。')
            finished = now()
            used = used_minutes(records, self.zone)[local_date(finished, self.zone)]
            if used + task.minutes > profile['minutes']:
                raise AppError(409, 'DAILY_BUDGET_EXCEEDED', '此任务超出今日剩余预算；原完成记录保留，请重排未完成任务。')
            db.execute('INSERT INTO progress(task_id,plan_id,finished) VALUES(?,?,?)', (task_id, active['id'], finished))
            db.execute('UPDATE profile SET rev=rev+1 WHERE id=1')
            return CompletionResponse(done=True)
