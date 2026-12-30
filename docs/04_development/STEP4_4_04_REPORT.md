# Step4.4-04 持久生成队列与发布接口

2026-12-26。本轮在 4.4-03 隔离评审基线之上完成持久队列、可信服务端快照、180 秒入队计时超时、重启中断、迟到丢弃、事务发布与只读讲义查询，并补齐原契约剩余 3 条路径（`POST /runs`、`GET /runs/{id}`、`GET /lessons/{id}`）。至此原 OpenAPI 12 条路径（加 `/health` 共 13 条）全部上线运行。**真实 DeepSeek 烟测与语义联调仍待单独费用授权及本地 `.env` 填写，本轮零付费调用。**

## 实现与边界

未修改原始 `schema.sql`、`openapi.json`、`workflow.py`、`reviewer.py`、`plans.py`、`papers.py` 及既有模块；仅增量扩展 `backend/app/schemas/business.py`（兼容既有 `RunContext` 调用），新增 `backend/app/services/runs.py` 与 `backend/app/api/runs.py`，并在 `backend/app/main.py` 接入 FastAPI `lifespan`。

1. **可信快照与幂等入队（`POST /api/v1/runs`，HTTP 202）**
   - 必需 `Idempotency-Key`，复用全表 `receipt`（摘要覆盖 method/path/规范化 body）与 `run.request_key` 唯一约束；同键同摘要幂等返回原 `run_id`，异内容或跨路由复用返回 `409 IDEMPOTENCY_CONFLICT`。
   - 短写事务（`BEGIN IMMEDIATE`）内从服务端数据库读取 `profile`（`base_rev`/目标/天数/预算）、当前 `active` 计划（`parent_plan_id`）、活动索引版本（`index_version`），以及基于 `paper` + `attempt` 的可信 `evidence_ids` 与 `feedback_action`；不信任客户端自填答题证据。
   - 触发卷不存在返回 `404 PAPER_NOT_FOUND`，触发卷考点与请求不一致返回 `422 TRIGGER_CONCEPT_MISMATCH`。入队同时持久化 `started` 与 `deadline = started + run_timeout_seconds`（默认 180 秒），事务提交后才唤醒后台 worker。
2. **原子领取与事务外执行（`RunWorker`）**
   - 单进程后台守护线程先清理超时 `queued` 任务，再以 `UPDATE run SET state='running' WHERE id=? AND state='queued'` 原子领取单条任务并立即释放 SQLite 写锁。
   - 在事务外统一通过既有 `reviewed_ports` + `invoke_workflow` 运行 LangGraph 五节点图与确定性/语义评审；等待模型或检索期间不持有数据库写锁，不阻塞答题、改档或只读查询。
   - 默认生产执行工厂保持 `allow_paid=False`，未经显式授权在发网络请求前以 `PAID_CALL_NOT_AUTHORIZED` 安全失败，绝不静默产生费用。
3. **180 秒硬截止、迟到丢弃与重启中断**
   - 截止时间从入队 `started` 计时（含排队与执行全阶段）；排队超时直接 `queued -> timeout`，执行超时由 worker 监控线程立刻写入 `running -> timeout`。
   - 所有终态（`ready`/`needs_input`/`failed`/`timeout`/`interrupted`）均不可逆；结果回写前必须在 `BEGIN IMMEDIATE` 中复核 `state='running'` 且未超过 `deadline`，迟到结果直接丢弃，不写入 `plan`、`lesson`、`citation` 或额外 `event`。
   - FastAPI `lifespan` 启动时仅对已初始化的受管数据库执行 `recover_interrupted()`，将遗留 `queued`/`running` 标为 `interrupted` 并记录 `SERVICE_RESTART_INTERRUPTED` 事件，**不自动重跑付费调用**，也不在数据库缺失时自动建库。
4. **原子事务发布、旧 `active` 保护与只读查询**
   - 仅当 `invoke_workflow` 返回 `draft_ready` 时，在单一 `BEGIN IMMEDIATE` 事务的 `SAVEPOINT publish_sp` 内重新校验 `profile.rev == base_rev`、目标/天数/分钟、`parent_plan_id == 当前 active`、`validate_plan` 以及最终召回引文完整性（`verify_rows`）。
   - 通过后仅插入 `plan.status='candidate'`（绝不绕过用户 `POST /plans/{id}/decision` 切换 `active`）与 `lesson` + `citation`；校验失败则回滚 `SAVEPOINT`，仅持久化事件并将 `run` 标为 `failed`，不留孤立计划/讲义，旧 `active` 计划与已完成记录完整保留。
   - `GET /api/v1/runs/{id}` 与 `GET /api/v1/lessons/{id}` 严格只读（`mode=ro`），零新增模型调用；`GET /lessons/{id}` 核验 `StoredLessonBody` 与 `citation` 表完整性。

## 真实验证与证据

- **自动化测试**：**`152 passed in 11.75s`**（原 139 项全量回归 + 13 项 4.4-04 新增测试），报告见 `docs/04_development/evidence/step4_4_04/pytest_results.xml`。
  - 覆盖：全部 12 条原契约路径形状与运行时 OpenAPI 核对、普通 GET 多次轮询零新增调用、同键幂等/异内容 409/跨路由 409/并发 4 线程同键去重、缺失参数与触发卷归属校验、真实两错→确认同错因→`adjust` 70→60 单次修订→候选生成→用户采纳切换、`retest` 通过 `resume`（拒绝保旧）与失败 `basic` 分支、T09 二次不合格停止与事件记录、180 秒默认入队截止与排队超时、T10 成绩先提交→执行超时→事务外不阻塞写锁→迟到结果与直接迟到提交均丢弃→成绩保持一次且旧 `active` 保留、进程重启 `queued`/`running` 双态中断零静默重跑、发布前 `base_rev` / `parent` 漂移回滚 `SAVEPOINT` 不留孤立记录、未授权默认 `allow_paid=False` 零网络拦截、`lesson` 引文缺失 503 完整性保护。
- **实时本地服务与代理验证**：重启后端加载 4.4-04 后执行 `scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_4_04`，前端/后端/代理/OpenAPI/Docs/前端模块全 `200`（见 `http_healthy.json`、`live_http_check.json`、`openapi_step4_4_04.json`）。
- **回归与保全**：`pip check` 通过（无新增依赖）；前端 `vue-tsc` + `vite build` 520 ms 通过；`docs/03_design/attachments_v1/design/check.py` 返回 `OK 42 concepts 57 edges 12 paths`；生产 SQLite 只读快照 `quick_check=ok`、`concept=42, edge=2, chunk=19, tag=57`，所有业务与运行表均为 `0`（见 `production_db_preservation.json`）。

## 当前边界与下一项任务

- **仍待外部条件/授权项**：真实 DeepSeek 单次烟测（4.4-01）与真实模型语义联调（4.4-02~04）仍待本地填写 Key 并获费用授权；正式核验题仍 0 道、已审核教材 1 节/19 片段与 2 条先修边、30 题独立评测候选待人工核验；未执行浏览器 UI 自动化。
- **下一开发任务**：
  1. 如需打通真实模型：先在 `.env` 本地填写 `DEEPSEEK_API_KEY` 与 `DEEPSEEK_MODEL=deepseek-flash`，获授权后执行 4.4-01 单次烟测及小样本联调；
  2. 代码侧下一阶段为 **Step 4.5-01（前端四入口路由、布局、暖黄设计 token 与五类公共状态）**，并逐步对接已全部就绪的 12 条原契约 API。

```powershell
& ./.conda/deeptutor/python.exe -X utf8 -m pytest -c backend/pytest.ini backend/tests --basetemp .tools/pytest-4404-2 -q
& ./.conda/deeptutor/python.exe -X utf8 scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_4_04
npm.cmd --prefix frontend run build
```
