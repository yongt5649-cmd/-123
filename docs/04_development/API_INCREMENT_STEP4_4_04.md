# Step4.4-04 持久队列与讲义接口协议增量

保留原 `schema.sql`、`openapi.json` 与 CSV。本阶段新增原契约最后 3 条路径；运行时现有 **13 条路径**（原契约 12 条全量 + `/api/v1/health`），完整运行 Schema 导出为 `openapi_step4_4_04.json`。

| 方法/路径（`/api/v1`） | 行为与约束 |
|---|---|
| `POST /runs` | 必需 `Idempotency-Key`；请求 `{kind, concept, trigger_id}`，返回 `202` 与 `{run_id}`；短写事务建立服务端可信快照并持久化 `queued` 与 `receipt`；同键异内容或跨路由返回 `409 IDEMPOTENCY_CONFLICT` |
| `GET /runs/{id}` | 严格只读（`mode=ro`），零新增模型调用；返回 `{state, events, result_id}`；`state` 枚举 `queued/running/ready/needs_input/failed/timeout/interrupted`；仅 `ready` 返回非空 `result_id` |
| `GET /lessons/{id}` | 严格只读（`mode=ro`）；返回 `{concept, sections[{text, refs}], practice}`；校验 `StoredLessonBody` 及 `citation` 表完整性 |

## 内部 JSON 模型扩展（不改 15 表 DDL）

- `run.snapshot`（兼容扩展 `RunContext`，`schema_version=1`）：保留原有 `kind/goal/days/minutes/schedule_date/trigger_id/index_version`，新增带默认值的 `concept`、`parent_plan_id`、`feedback_action`、`evidence_ids`、`deadline`（UTC ISO-8601）、`result_id`、`lesson_id`、`error_code`。
- `event.detail`（`StoredEventDetail`，`schema_version=1`）：保存 `reason`、`refs`、`revision_count`、`input_summary`、`output_summary`、`evidence_ids`、`token_usage`、`error_code`、`error_message`；严禁保存密钥、原始异常堆栈或隐藏推理。
- `lesson.body`（`StoredLessonBody`，`schema_version=1`）：保存 `title`、`sections[{text, refs}]`、`practice`，并与 `citation(lesson_id, chunk_id, claim_no)` 逐条一致。

## 主要业务错误码

- `404`：`RUN_NOT_FOUND`、`LESSON_NOT_FOUND`、`PAPER_NOT_FOUND`
- `409`：`PROFILE_REQUIRED`、`IDEMPOTENCY_CONFLICT`、`STALE_PLAN`、`STALE_PARENT`、`INDEX_SNAPSHOT_MISMATCH`
- `422`：`UNKNOWN_CONCEPT`、`TRIGGER_CONCEPT_MISMATCH`、`CITATION_NOT_RETRIEVED`、`RETRIEVAL_CONTEXT_REQUIRED`
- `503`：`DATABASE_NOT_INITIALIZED`、`SCHEMA_VERSION_MISMATCH`、`INVALID_STORED_DOCUMENT`
