"""Step 4.4-04 持久生成队列、可信快照、原子发布与只读讲义查询。

关键边界：
- 仅使用原始 run/event/receipt/plan/lesson/citation 表，不改动 DDL。
- POST /runs 在短写事务内建立可信服务端快照并持久化 queued 与 receipt。
- 单机后台 worker 短事务领取并在事务外调用 reviewed_ports 与 invoke_workflow。
- 180 秒（可配置）硬截止从入队 started 计时；迟到结果不得覆盖任何终态。
- 服务重启将未完成 run 标为 interrupted，不静默自动重跑付费调用。
- GET /runs/{id} 与 GET /lessons/{id} 严格只读，零新增模型调用。
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3
import threading
from typing import Callable

from pydantic import ValidationError

from app.agents.deepseek import DeepSeekClient
from app.agents.reviewer import reviewed_ports, semantic_deepseek
from app.agents.role_ports import deepseek_ports
from app.agents.workflow import Diagnosis, LessonDraft, Ports, Review, Snapshot, invoke_workflow
from app.core.errors import AppError
from app.core.settings import Settings
from app.db.database import Database
from app.rag.embedding import LocalBGE
from app.rag.index import load_index, verify_rows
from app.rag.retrieval import RetrievalContext, Retriever
from app.repositories.common import Receipt, dump, identifier, parse, require_concept, require_profile
from app.schemas.business import (LessonResponse, LessonSection, PaperDocument, PlanBody, PublicEvent,
                                  RunContext, RunCreated, RunInput, RunStatusResponse, StoredEventDetail,
                                  StoredLessonBody)
from app.services.plan_validation import local_date, validate_plan

NON_TERMINAL_STATES = frozenset({'queued', 'running'})
TERMINAL_STATES = frozenset({'ready', 'needs_input', 'failed', 'timeout', 'interrupted'})
VALID_FEEDBACK_ACTIONS = frozenset({'continue', 'needs_input', 'confirm', 'adjust', 'resume', 'basic', 'keep_path'})


@dataclass(frozen=True)
class ExecutionBundle:
    """单次 run 执行所需的隔离或生产端口集合；由 RunWorker 统一包上 reviewed_ports。"""
    ports: Ports
    retrieve: Callable[[dict], RetrievalContext | None]
    assess: Callable[[dict], object]
    usage_records: list[dict]


RunnerFactory = Callable[[Database, Snapshot], ExecutionBundle]


def default_runner_factory(settings: Settings, *, allow_paid: bool = False) -> RunnerFactory:
    """默认生产执行工厂；allow_paid 默认 False，未经显式授权绝不发起付费网络请求。"""
    embedder_holder: list[LocalBGE] = []
    embedder_lock = threading.Lock()

    def get_embedder() -> LocalBGE:
        with embedder_lock:
            if not embedder_holder:
                embedder_holder.append(LocalBGE(settings.embedding_model_path))
            return embedder_holder[0]

    def factory(database: Database, _snapshot: Snapshot) -> ExecutionBundle:
        client = DeepSeekClient(settings)

        def retrieve(snapshot_dict: dict) -> RetrievalContext:
            ctx = snapshot_dict['context']
            concept_id = ctx.get('concept') or ctx['goal']
            query_parts: list[str] = []
            with database.transaction() as db:
                row = db.execute('SELECT name FROM concept WHERE id=?', (concept_id,)).fetchone()
                if row:
                    query_parts.append(row['name'])
                cause_row = db.execute(
                    'SELECT a.cause FROM attempt a JOIN question q ON q.id=a.qid '
                    'WHERE q.main=? AND a.cause IS NOT NULL ORDER BY a.id DESC LIMIT 1',
                    (concept_id,),
                ).fetchone()
                if cause_row and cause_row['cause']:
                    query_parts.append(cause_row['cause'])
            query_text = ' '.join(query_parts) or concept_id
            retriever = Retriever(database, settings.vector_store_path, get_embedder())
            return retriever.search(query_text, concepts=[concept_id])

        def evidence_loader(snapshot_dict: dict) -> list[dict]:
            result = retrieve(snapshot_dict)
            return [doc.model_dump() for doc in result.documents]

        ports, usage_records = deepseek_ports(client, allow_paid=allow_paid, evidence_loader=evidence_loader)
        assess = semantic_deepseek(client, allow_paid=allow_paid)
        return ExecutionBundle(ports=ports, retrieve=retrieve, assess=assess, usage_records=usage_records)

    return factory


def _parse_utc(timestamp: str) -> datetime:
    parsed = datetime.fromisoformat(timestamp)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _unique_ordered(values: list[str]) -> list[str]:
    return list(dict.fromkeys(v for v in values if v))


def _elapsed_ms(started: str, ended_dt: datetime) -> int:
    delta = (ended_dt - _parse_utc(started)).total_seconds()
    return max(0, round(delta * 1000))


class RunService:
    """负责 run 入队、只读查询、超时/中断恢复、原子领取与事务发布。"""

    def __init__(
        self,
        database: Database,
        vector_store_path: Path,
        *,
        zone: str = 'Asia/Hong_Kong',
        timeout_seconds: float = 180.0,
        clock: Callable[[], datetime] | None = None,
    ):
        self.database = database
        self.vector_store_path = vector_store_path
        self.zone = zone
        self.timeout_seconds = float(timeout_seconds)
        self._clock = clock or (lambda: datetime.now(timezone.utc))

    def now_dt(self) -> datetime:
        current = self._clock()
        return current.replace(tzinfo=timezone.utc) if current.tzinfo is None else current.astimezone(timezone.utc)

    @staticmethod
    def _load_trusted_evidence(
        db: sqlite3.Connection,
        value: RunInput,
    ) -> tuple[str, list[str]]:
        """仅从服务端已提交的正式试卷与 attempt 装载证据，拒绝信任客户端自填结果。"""
        if value.trigger_id:
            paper_row = db.execute('SELECT kind,items FROM paper WHERE id=?', (value.trigger_id,)).fetchone()
            if paper_row is None:
                raise AppError(404, 'PAPER_NOT_FOUND', '触发试卷不存在。')
            document = parse(PaperDocument, paper_row['items'])
            if document.concept != value.concept:
                raise AppError(422, 'TRIGGER_CONCEPT_MISMATCH', '触发试卷与请求知识点不一致。')
            attempts = db.execute(
                'SELECT qid FROM attempt WHERE paper_id=? AND correct IS NOT NULL ORDER BY id ASC',
                (value.trigger_id,),
            ).fetchall()
            evidence_ids = _unique_ordered([row['qid'] for row in attempts])
            feedback_action = 'continue'
            if evidence_ids:
                last_qid = evidence_ids[-1]
                saved = document.responses.get(last_qid)
                if saved is not None and saved.result.counted and saved.result.next in VALID_FEEDBACK_ACTIONS:
                    candidate_action = saved.result.next
                    # 校验触发卷类型与分流方向一致，防止非确认/复测卷绕过教学规则。
                    if candidate_action == 'adjust' and paper_row['kind'] != 'confirm':
                        feedback_action = 'continue'
                    elif candidate_action in ('resume', 'basic') and paper_row['kind'] != 'retest':
                        feedback_action = 'continue'
                    else:
                        feedback_action = candidate_action
            return feedback_action, evidence_ids

        if value.kind == 'plan':
            recent = db.execute(
                'SELECT qid FROM attempt WHERE correct IS NOT NULL ORDER BY id DESC LIMIT 50'
            ).fetchall()
            return 'continue', _unique_ordered([row['qid'] for row in reversed(recent)])
        return 'continue', []

    def enqueue(self, value: RunInput, key: str) -> RunCreated:
        """短写事务：校验参数、装载可信快照、落库 queued 与 202 幂等回执。"""
        manifest = load_index(self.vector_store_path, required=False)
        index_version = manifest.version if manifest else ''
        with self.database.transaction(write=True) as db:
            receipt = Receipt(db, key, 'POST', '/runs', value.model_dump())
            cached = receipt.replay()
            if cached is not None:
                return RunCreated.model_validate(cached)
            profile = require_profile(db)
            require_concept(db, value.concept)
            feedback_action, evidence_ids = self._load_trusted_evidence(db, value)
            active = db.execute("SELECT id FROM plan WHERE status='active'").fetchone()
            started_dt = self.now_dt()
            deadline_dt = started_dt + timedelta(seconds=self.timeout_seconds)
            context = RunContext(
                kind=value.kind,
                goal=profile['goal'],
                days=profile['days'],
                minutes=profile['minutes'],
                schedule_date=local_date(started_dt.isoformat(), self.zone).isoformat(),
                trigger_id=value.trigger_id,
                index_version=index_version,
                concept=value.concept,
                parent_plan_id=active['id'] if active else None,
                feedback_action=feedback_action,
                evidence_ids=evidence_ids,
                deadline=deadline_dt.isoformat(),
            )
            run_id = identifier('run')
            db.execute(
                "INSERT INTO run(id,request_key,base_rev,state,snapshot,revision,started,ended) "
                "VALUES(?,?,?,'queued',?,0,?,NULL)",
                (run_id, key, profile['rev'], dump(context), started_dt.isoformat()),
            )
            response = RunCreated(run_id=run_id)
            receipt.save(response, status=202)
            return response

    def get(self, run_id: str) -> RunStatusResponse:
        """严格只读：不触发生成、不写库、不延长或改写任务状态。"""
        with self.database.transaction(write=False) as db:
            run = db.execute('SELECT * FROM run WHERE id=?', (run_id,)).fetchone()
            if run is None:
                raise AppError(404, 'RUN_NOT_FOUND', '生成任务不存在。')
            context = parse(RunContext, run['snapshot'])
            rows = db.execute('SELECT seq,agent,status,detail,ms FROM event WHERE run_id=? ORDER BY seq ASC', (run_id,)).fetchall()
            events: list[PublicEvent] = []
            for row in rows:
                detail = parse(StoredEventDetail, row['detail'])
                events.append(PublicEvent(
                    seq=row['seq'],
                    agent=row['agent'],
                    status=row['status'],
                    reason=detail.reason,
                    refs=detail.refs,
                    ms=row['ms'],
                    revision=detail.revision_count,
                ))
            result_id = context.result_id if run['state'] == 'ready' else ''
            return RunStatusResponse(state=run['state'], events=events, result_id=result_id)

    def recover_interrupted(self) -> list[str]:
        """启动恢复：将上次进程遗留的 queued/running 标为 interrupted，绝不自动重跑付费调用。"""
        if not self.database.path.is_file():
            return []
        try:
            with self.database.transaction(write=True) as db:
                rows = db.execute(
                    "SELECT * FROM run WHERE state IN ('queued','running') ORDER BY started ASC, id ASC"
                ).fetchall()
                if not rows:
                    return []
                now_dt = self.now_dt()
                interrupted: list[str] = []
                for row in rows:
                    context = parse(RunContext, row['snapshot']).model_copy(
                        update={'result_id': '', 'lesson_id': '', 'error_code': 'SERVICE_RESTART_INTERRUPTED'}
                    )
                    next_seq = db.execute(
                        'SELECT coalesce(max(seq), 0) + 1 FROM event WHERE run_id=?', (row['id'],)
                    ).fetchone()[0]
                    detail = StoredEventDetail(
                        reason='服务重启导致未完成任务中断，未自动重跑，请确认后重新发起。',
                        revision_count=row['revision'],
                        output_summary='interrupted_on_restart',
                        error_code='SERVICE_RESTART_INTERRUPTED',
                        error_message='服务重启中断',
                    )
                    db.execute(
                        'INSERT INTO event(run_id,seq,agent,status,detail,ms) VALUES(?,?,?,?,?,?)',
                        (row['id'], next_seq, 'scheduler', 'interrupted', dump(detail), _elapsed_ms(row['started'], now_dt)),
                    )
                    cursor = db.execute(
                        "UPDATE run SET state='interrupted', snapshot=?, ended=? "
                        "WHERE id=? AND state IN ('queued','running')",
                        (dump(context), now_dt.isoformat(), row['id']),
                    )
                    if cursor.rowcount == 1:
                        interrupted.append(row['id'])
                return interrupted
        except AppError as error:
            if error.code in ('DATABASE_NOT_INITIALIZED', 'SCHEMA_VERSION_MISMATCH', 'UNMANAGED_DATABASE'):
                return []
            raise

    def _expire_overdue_queued(self, db: sqlite3.Connection, now_dt: datetime) -> list[str]:
        expired: list[str] = []
        rows = db.execute("SELECT * FROM run WHERE state='queued' ORDER BY started ASC, id ASC").fetchall()
        for row in rows:
            context = parse(RunContext, row['snapshot'])
            deadline_dt = _parse_utc(context.deadline) if context.deadline else (
                _parse_utc(row['started']) + timedelta(seconds=self.timeout_seconds)
            )
            if now_dt < deadline_dt:
                continue
            updated_context = context.model_copy(update={'result_id': '', 'lesson_id': '', 'error_code': 'RUN_TIMEOUT'})
            next_seq = db.execute(
                'SELECT coalesce(max(seq), 0) + 1 FROM event WHERE run_id=?', (row['id'],)
            ).fetchone()[0]
            detail = StoredEventDetail(
                reason='排队等待已超过时限，任务已终止；旧计划与已提交成绩保留。',
                revision_count=row['revision'],
                output_summary='queue_timeout',
                error_code='RUN_TIMEOUT',
                error_message='排队超时',
            )
            db.execute(
                'INSERT INTO event(run_id,seq,agent,status,detail,ms) VALUES(?,?,?,?,?,?)',
                (row['id'], next_seq, 'scheduler', 'timeout', dump(detail), _elapsed_ms(row['started'], now_dt)),
            )
            cursor = db.execute(
                "UPDATE run SET state='timeout', snapshot=?, ended=? WHERE id=? AND state='queued'",
                (dump(updated_context), now_dt.isoformat(), row['id']),
            )
            if cursor.rowcount == 1:
                expired.append(row['id'])
        return expired

    def expire_queued(self) -> list[str]:
        if not self.database.path.is_file():
            return []
        with self.database.transaction(write=True) as db:
            return self._expire_overdue_queued(db, self.now_dt())

    def claim_next(self) -> tuple[Snapshot, datetime] | None:
        """原子领取队列中最早的一条未超时 queued 任务，将其推进到 running 后立即释放写锁。"""
        if not self.database.path.is_file():
            return None
        with self.database.transaction(write=True) as db:
            now_dt = self.now_dt()
            self._expire_overdue_queued(db, now_dt)
            row = db.execute(
                "SELECT * FROM run WHERE state='queued' ORDER BY started ASC, id ASC LIMIT 1"
            ).fetchone()
            if row is None:
                return None
            cursor = db.execute(
                "UPDATE run SET state='running' WHERE id=? AND state='queued'", (row['id'],)
            )
            if cursor.rowcount != 1:
                return None
            context = parse(RunContext, row['snapshot'])
            deadline_dt = _parse_utc(context.deadline) if context.deadline else (
                _parse_utc(row['started']) + timedelta(seconds=self.timeout_seconds)
            )
            snapshot = Snapshot(
                run_id=row['id'],
                base_rev=row['base_rev'],
                context=context,
                feedback_action=context.feedback_action,
                evidence_ids=list(context.evidence_ids),
            )
            return snapshot, deadline_dt

    def mark_timeout(self, run_id: str, *, reason: str = '任务从入队起计已超过时限，已终止；旧计划与已提交成绩保留。') -> bool:
        """仅允许非终态进入 timeout；已达终态时直接返回 False。"""
        with self.database.transaction(write=True) as db:
            row = db.execute('SELECT * FROM run WHERE id=?', (run_id,)).fetchone()
            if row is None or row['state'] not in NON_TERMINAL_STATES:
                return False
            now_dt = self.now_dt()
            context = parse(RunContext, row['snapshot']).model_copy(
                update={'result_id': '', 'lesson_id': '', 'error_code': 'RUN_TIMEOUT'}
            )
            next_seq = db.execute(
                'SELECT coalesce(max(seq), 0) + 1 FROM event WHERE run_id=?', (run_id,)
            ).fetchone()[0]
            detail = StoredEventDetail(
                reason=reason,
                revision_count=row['revision'],
                output_summary='execution_timeout',
                error_code='RUN_TIMEOUT',
                error_message='任务超时',
            )
            db.execute(
                'INSERT INTO event(run_id,seq,agent,status,detail,ms) VALUES(?,?,?,?,?,?)',
                (run_id, next_seq, 'scheduler', 'timeout', dump(detail), _elapsed_ms(row['started'], now_dt)),
            )
            cursor = db.execute(
                "UPDATE run SET state='timeout', snapshot=?, ended=? WHERE id=? AND state IN ('queued','running')",
                (dump(context), now_dt.isoformat(), run_id),
            )
            return cursor.rowcount == 1

    @staticmethod
    def _build_event_rows(
        workflow_events: list[dict],
        traces: dict[tuple[str, int], dict],
        usage_records: list[dict],
        snapshot: Snapshot,
    ) -> list[tuple[str, str, StoredEventDetail, int]]:
        usage_by_agent: dict[str, list[dict]] = {}
        for rec in usage_records:
            usage_by_agent.setdefault(rec.get('agent', ''), []).append(rec)
        usage_cursor: dict[str, int] = {}

        rows: list[tuple[str, str, StoredEventDetail, int]] = []
        for item in workflow_events:
            agent = str(item['agent'])
            status = str(item['status'])
            revision = min(1, max(0, int(item.get('revision', 0))))
            ms = max(0, int(item.get('ms', 0)))
            code = str(item.get('code', ''))

            trace = traces.get((agent, revision), {})
            usage = None
            records = usage_by_agent.get(agent, [])
            idx = usage_cursor.get(agent, 0)
            if idx < len(records):
                usage = records[idx].get('usage')
                usage_cursor[agent] = idx + 1

            if agent == 'scheduler':
                reason = '触发证据不足或与任务类型不匹配，需补充正式答题。' if status == 'needs_input' else f'调度 {snapshot.context.kind} 流程。'
                refs = list(snapshot.evidence_ids)
                input_summary = f'kind={snapshot.context.kind}, concept={snapshot.context.concept or snapshot.context.goal}'
                output_summary = status
            elif status == 'failed' and code:
                err_msg = trace.get('error_message', '')
                reason = f'{code}: {err_msg}' if err_msg else code
                refs = []
                input_summary = trace.get('input_summary', f'revision={revision}')
                output_summary = code
            else:
                reason = trace.get('reason') or (code or status)
                refs = list(trace.get('refs', []))
                input_summary = trace.get('input_summary', f'revision={revision}')
                output_summary = trace.get('output_summary', status)

            detail = StoredEventDetail(
                reason=reason,
                refs=_unique_ordered(refs),
                revision_count=revision,
                input_summary=input_summary,
                output_summary=output_summary,
                evidence_ids=_unique_ordered(refs),
                token_usage=usage,
                error_code=code,
                error_message=trace.get('error_message', code if status == 'failed' else ''),
            )
            rows.append((agent, status, detail, ms))
        return rows

    def commit_workflow_result(
        self,
        snapshot: Snapshot,
        result: dict,
        *,
        traces: dict[tuple[str, int], dict],
        captured_contexts: list[RetrievalContext],
        usage_records: list[dict],
        deadline_dt: datetime,
    ) -> str:
        """单事务原子提交：迟到丢弃、终态保护、发布前重新 CAS 与候选/讲义落库。"""
        run_id = snapshot.run_id
        with self.database.transaction(write=True) as db:
            row = db.execute('SELECT * FROM run WHERE id=?', (run_id,)).fetchone()
            if row is None or row['state'] != 'running':
                # 已被超时或重启中断置为终态：严格丢弃迟到结果，不写入任何计划、讲义或事件。
                return 'discarded'

            now_dt = self.now_dt()
            if now_dt >= deadline_dt:
                context = parse(RunContext, row['snapshot']).model_copy(
                    update={'result_id': '', 'lesson_id': '', 'error_code': 'RUN_TIMEOUT'}
                )
                next_seq = db.execute(
                    'SELECT coalesce(max(seq), 0) + 1 FROM event WHERE run_id=?', (run_id,)
                ).fetchone()[0]
                detail = StoredEventDetail(
                    reason='结果到达时已超过入队时限，已丢弃迟到结果；旧计划与已提交成绩保留。',
                    revision_count=row['revision'],
                    output_summary='late_result_timeout',
                    error_code='RUN_TIMEOUT',
                    error_message='任务超时',
                )
                db.execute(
                    'INSERT INTO event(run_id,seq,agent,status,detail,ms) VALUES(?,?,?,?,?,?)',
                    (run_id, next_seq, 'scheduler', 'timeout', dump(detail), _elapsed_ms(row['started'], now_dt)),
                )
                cursor = db.execute(
                    "UPDATE run SET state='timeout', snapshot=?, ended=? WHERE id=? AND state='running'",
                    (dump(context), now_dt.isoformat(), run_id),
                )
                return 'timeout' if cursor.rowcount == 1 else 'discarded'

            context = parse(RunContext, row['snapshot'])
            revision = min(1, max(0, int(result.get('revision', 0))))
            wf_status = str(result.get('status', 'failed'))
            event_rows = self._build_event_rows(result.get('events', []), traces, usage_records, snapshot)

            final_state: str
            if wf_status == 'draft_ready':
                db.execute('SAVEPOINT publish_sp')
                try:
                    profile = db.execute('SELECT * FROM profile WHERE id=1').fetchone()
                    if (profile is None or profile['rev'] != row['base_rev']
                            or (profile['goal'], profile['days'], profile['minutes']) != (context.goal, context.days, context.minutes)):
                        raise AppError(409, 'STALE_PLAN', '学习档案或答题状态在生成期间已变化，已保留原计划。')

                    lesson_id = ''
                    if result.get('lesson') is not None:
                        if not captured_contexts:
                            raise AppError(422, 'RETRIEVAL_CONTEXT_REQUIRED', '缺少实际召回上下文，拒绝发布讲义。')
                        retrieval_ctx = captured_contexts[-1]
                        if not context.index_version or retrieval_ctx.index_version != context.index_version:
                            raise AppError(409, 'INDEX_SNAPSHOT_MISMATCH', '检索版本与任务快照不一致，拒绝发布讲义。')
                        draft = LessonDraft.model_validate(result['lesson'])
                        doc_lookup = {d.id: d for d in retrieval_ctx.documents}
                        sections: list[LessonSection] = []
                        verified_docs = {}
                        for claim in draft.claims:
                            deduped_refs = _unique_ordered(claim.refs)
                            if not deduped_refs or any(ref not in doc_lookup for ref in deduped_refs):
                                raise AppError(422, 'CITATION_NOT_RETRIEVED', '引用不属于本次最终召回，拒绝发布讲义。')
                            for ref in deduped_refs:
                                verified_docs[ref] = doc_lookup[ref]
                            sections.append(LessonSection(text=claim.text, refs=deduped_refs))
                        verify_rows(db, list(verified_docs.values()))
                        lesson_concept = context.concept or context.goal
                        require_concept(db, lesson_concept)
                        stored_lesson = StoredLessonBody(title=draft.title, sections=sections, practice=[])
                        lesson_id = identifier('lesson')
                        db.execute(
                            'INSERT INTO lesson(id,run_id,concept_id,body) VALUES(?,?,?,?)',
                            (lesson_id, run_id, lesson_concept, dump(stored_lesson)),
                        )
                        for claim_no, section in enumerate(sections, 1):
                            for chunk_id in section.refs:
                                db.execute(
                                    'INSERT INTO citation(lesson_id,chunk_id,claim_no) VALUES(?,?,?)',
                                    (lesson_id, chunk_id, claim_no),
                                )

                    if context.kind != 'lesson':
                        active = db.execute("SELECT id FROM plan WHERE status='active'").fetchone()
                        current_active_id = active['id'] if active else None
                        if current_active_id != context.parent_plan_id:
                            raise AppError(409, 'STALE_PARENT', '生效计划在生成期间已变化，已保留当前生效计划。')
                        if result.get('plan') is None:
                            raise AppError(422, 'PLAN_DRAFT_MISSING', '缺少可发布的候选计划。')
                        plan_body = PlanBody.model_validate(result['plan'])
                        validate_plan(db, plan_body, context, self.zone)
                        plan_id = identifier('plan')
                        # 只写 candidate，绝不绕过用户采纳直接切换 active。
                        db.execute(
                            "INSERT INTO plan(id,parent,run_id,status,body) VALUES(?,?,?,'candidate',?)",
                            (plan_id, current_active_id, run_id, dump(plan_body)),
                        )
                        result_id = plan_id
                    else:
                        if not lesson_id:
                            raise AppError(422, 'LESSON_DRAFT_MISSING', '缺少可发布的讲义草稿。')
                        result_id = lesson_id

                    db.execute('RELEASE SAVEPOINT publish_sp')
                    context = context.model_copy(update={'result_id': result_id, 'lesson_id': lesson_id, 'error_code': ''})
                    final_state = 'ready'
                except (AppError, ValidationError, sqlite3.IntegrityError) as error:
                    db.execute('ROLLBACK TO SAVEPOINT publish_sp')
                    db.execute('RELEASE SAVEPOINT publish_sp')
                    err_code = error.code if isinstance(error, AppError) else 'PUBLISH_VALIDATION_FAILED'
                    err_msg = error.message if isinstance(error, AppError) else '发布前一致性校验失败，已保留原计划。'
                    event_rows.append((
                        'reviewer',
                        'failed',
                        StoredEventDetail(
                            reason=f'{err_code}: {err_msg}',
                            revision_count=revision,
                            output_summary='publish_rejected',
                            error_code=err_code,
                            error_message=err_msg,
                        ),
                        0,
                    ))
                    context = context.model_copy(update={'result_id': '', 'lesson_id': '', 'error_code': err_code})
                    final_state = 'failed'
            elif wf_status == 'needs_input':
                context = context.model_copy(update={'result_id': '', 'lesson_id': '', 'error_code': ''})
                final_state = 'needs_input'
            else:
                last_code = ''
                if result.get('events'):
                    last_code = str(result['events'][-1].get('code', ''))
                err_code = last_code or wf_status.upper()
                context = context.model_copy(update={'result_id': '', 'lesson_id': '', 'error_code': err_code})
                final_state = 'failed'

            next_seq = db.execute(
                'SELECT coalesce(max(seq), 0) + 1 FROM event WHERE run_id=?', (run_id,)
            ).fetchone()[0]
            for offset, (agent, status, detail, ms) in enumerate(event_rows):
                db.execute(
                    'INSERT INTO event(run_id,seq,agent,status,detail,ms) VALUES(?,?,?,?,?,?)',
                    (run_id, next_seq + offset, agent, status, dump(detail), ms),
                )
            cursor = db.execute(
                "UPDATE run SET state=?, revision=?, snapshot=?, ended=? WHERE id=? AND state='running'",
                (final_state, revision, dump(context), now_dt.isoformat(), run_id),
            )
            if cursor.rowcount != 1:
                raise AppError(409, 'RUN_STATE_CHANGED', '任务已进入终态，拒绝覆写。')
            return final_state


class LessonService:
    """严格只读的讲义与引文查询服务。"""

    def __init__(self, database: Database):
        self.database = database

    def get(self, lesson_id: str) -> LessonResponse:
        with self.database.transaction(write=False) as db:
            row = db.execute('SELECT id,concept_id,body FROM lesson WHERE id=?', (lesson_id,)).fetchone()
            if row is None:
                raise AppError(404, 'LESSON_NOT_FOUND', '讲义不存在。')
            body = parse(StoredLessonBody, row['body'])
            citation_rows = db.execute(
                'SELECT claim_no,chunk_id FROM citation WHERE lesson_id=?', (lesson_id,)
            ).fetchall()
            cited = {(r['claim_no'], r['chunk_id']) for r in citation_rows}
            for claim_no, section in enumerate(body.sections, 1):
                if any((claim_no, ref) not in cited for ref in section.refs):
                    raise AppError(503, 'INVALID_STORED_DOCUMENT', '讲义引文记录不完整，操作已停止。')
            return LessonResponse(concept=row['concept_id'], sections=body.sections, practice=body.practice)


class RunWorker:
    """单进程后台持久队列 worker；模型与评审在写事务外执行，严格遵守入队截止时间。"""

    def __init__(
        self,
        service: RunService,
        runner_factory: RunnerFactory,
        *,
        poll_interval: float = 0.05,
    ):
        self.service = service
        self.runner_factory = runner_factory
        self.poll_interval = poll_interval
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name='deeptutor-run-worker', daemon=True)
        self._thread.start()

    def notify(self) -> None:
        self._wake.set()

    def stop(self, timeout: float = 2.0) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread is not None and self._thread.is_alive():
            self._thread.join(timeout=timeout)
        self._thread = None

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                claimed = self.service.claim_next()
            except AppError:
                claimed = None
            except Exception:
                claimed = None
            if claimed is None:
                self._wake.wait(timeout=self.poll_interval)
                self._wake.clear()
                continue
            snapshot, deadline_dt = claimed
            self._execute_claimed(snapshot, deadline_dt)

    def _execute_claimed(self, snapshot: Snapshot, deadline_dt: datetime) -> None:
        """在 SQLite 事务外执行 reviewed_ports + invoke_workflow，并实施硬截止与迟到丢弃。"""
        traces: dict[tuple[str, int], dict] = {}
        captured_contexts: list[RetrievalContext] = []
        usage_records: list[dict] = []
        done = threading.Event()
        outcome: dict = {}

        def work() -> None:
            try:
                bundle = self.runner_factory(self.service.database, snapshot)
                usage_records.extend(bundle.usage_records)

                def capture_retrieve(snap_dict: dict) -> RetrievalContext | None:
                    ctx = bundle.retrieve(snap_dict)
                    if ctx is not None:
                        captured_contexts.append(ctx)
                    return ctx

                guarded = reviewed_ports(
                    bundle.ports,
                    self.service.database,
                    capture_retrieve,
                    bundle.assess,
                    zone=self.service.zone,
                )

                def observe(role: str, fn: Callable):
                    def wrapped(state: dict):
                        rev = int(state.get('revision', 0))
                        try:
                            out = fn(state)
                        except AppError as error:
                            traces[(role, rev)] = {
                                'reason': f'{error.code}: {error.message}',
                                'refs': [],
                                'output_summary': error.code,
                                'error_message': error.message,
                            }
                            raise
                        except Exception:
                            traces[(role, rev)] = {
                                'reason': '节点执行失败。',
                                'refs': [],
                                'output_summary': 'NODE_FAILED',
                                'error_message': '节点执行失败。',
                            }
                            raise
                        traces[(role, rev)] = self._summarize_output(role, out)
                        return out
                    return wrapped

                observed = Ports(
                    diagnosis=observe('diagnosis', guarded.diagnosis),
                    planner=observe('planner', guarded.planner),
                    tutor=observe('tutor', guarded.tutor),
                    reviewer=observe('reviewer', guarded.reviewer),
                )
                result = invoke_workflow(observed, snapshot)
                # 将动态追加的 usage_records 同步出来（deepseek_ports 在调用时追加）。
                usage_records[:] = list(bundle.usage_records)
                outcome['result'] = result
            except Exception as error:
                code = error.code if isinstance(error, AppError) else 'WORKER_FAILED'
                outcome['result'] = {
                    'status': 'failed',
                    'revision': 0,
                    'events': [{'seq': 1, 'agent': 'scheduler', 'status': 'failed', 'ms': 0, 'revision': 0, 'code': code}],
                }
            finally:
                done.set()

        exec_thread = threading.Thread(target=work, name=f'deeptutor-run-{snapshot.run_id[:8]}', daemon=True)
        exec_thread.start()

        while not done.is_set():
            if self._stop.is_set():
                # 进程正在关闭：保留 running 状态，由下次启动的 recover_interrupted 显式标为 interrupted。
                return
            remaining = (deadline_dt - self.service.now_dt()).total_seconds()
            if remaining <= 0:
                self.service.mark_timeout(snapshot.run_id)
                return
            done.wait(timeout=min(remaining, self.poll_interval))

        if self._stop.is_set():
            return
        try:
            self.service.commit_workflow_result(
                snapshot,
                outcome['result'],
                traces=traces,
                captured_contexts=captured_contexts,
                usage_records=usage_records,
                deadline_dt=deadline_dt,
            )
        except Exception:
            # 保护 worker 线程不因意外异常退出。
            pass

    @staticmethod
    def _summarize_output(role: str, out) -> dict:
        data = out.model_dump() if hasattr(out, 'model_dump') else dict(out)
        if role == 'diagnosis':
            parsed = Diagnosis.model_validate(data)
            return {
                'reason': parsed.summary,
                'refs': list(parsed.evidence_ids),
                'output_summary': f'action={parsed.action}, evidence={len(parsed.evidence_ids)}',
            }
        if role == 'planner':
            parsed = PlanBody.model_validate(data)
            task_count = sum(len(d.tasks) for d in parsed.days)
            return {
                'reason': parsed.reason,
                'refs': [t.concept for d in parsed.days for t in d.tasks],
                'output_summary': f'days={len(parsed.days)}, tasks={task_count}, deferred={len(parsed.deferred)}',
            }
        if role == 'tutor':
            parsed = LessonDraft.model_validate(data)
            refs = [ref for claim in parsed.claims for ref in claim.refs]
            return {
                'reason': f'{parsed.title}（{len(parsed.claims)}条结论）',
                'refs': refs,
                'output_summary': f'claims={len(parsed.claims)}, refs={len(_unique_ordered(refs))}',
            }
        if role == 'reviewer':
            parsed = Review.model_validate(data)
            reason = '评审通过。' if parsed.decision == 'accept' else '; '.join(parsed.issues) or parsed.decision
            return {
                'reason': reason,
                'refs': [],
                'output_summary': f'decision={parsed.decision}, issues={len(parsed.issues)}',
            }
        return {'reason': role, 'refs': [], 'output_summary': role}
