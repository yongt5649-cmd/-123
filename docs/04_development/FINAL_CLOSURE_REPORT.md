# DeepTutor 项目结项报告（V1.0 实测版）

**课题名称**：基于知识图谱增强 RAG 与多智能体协同的自适应学习系统设计与实现——以深度学习课程为例  
**企业课题编号**：XH-202630（上海云之脑智能科技有限公司）  
**报告日期**：2026-12-26（Asia/Hong_Kong）  
**代码基线**：Step 4.4-04 持久队列全量上线 + Step 4.5-01 前端四入口只读骨架 + Step 4.7 验收测试与消融评测框架  
**真实性声明**：本报告所有数据均来自本机实测输出、自动化测试 XML、SQLite 只读快照、无头浏览器实测截图与封存哈希校验；**全过程付费 API 调用为 `0` 次**，未完成或未授权的内容、交互与批量模型实验均逐项如实标明限制与缺测状态，绝不伪造指标或虚构教学效果。

---

## 一、项目概况与实测交付规模

DeepTutor 面向学习深度学习（PyTorch）七章课程的高校学生，采用单机单学习档案架构，目标是将学习档案、核验题判分、人工审核知识依赖图、可追溯本地教材检索与用户确认的计划调整形成闭环。

截至本结项基线，源码仓库（`01_项目源码/DeepTutor`）实测代码与资产规模如下：

| 维度 | 实测数量 / 状态 | 说明与证据 |
|---|---:|---|
| 后端业务源码（`backend/app/`） | **39** 个 `.py` 模块 | 覆盖 `api`、`core`、`db`、`repositories`、`schemas`、`services`、`knowledge_graph`、`rag`、`agents` |
| 后端自动化测试（`backend/tests/`） | **14** 个文件 / **167 passed** | 13.74 s 全通过（0 失败），证据：`docs/04_development/evidence/step4_7/pytest_results.xml` |
| 前端源码（`frontend/src/`） | **13** 个 TS/Vue/CSS 文件 | `vue-tsc --noEmit && vite build` 474 ms 通过；四入口只读骨架 + 12 接口强类型封装 |
| 在线 HTTP 接口（`/api/v1`） | **13** 条路径（原契约 **12/12** 全齐） | 12 条原 OpenAPI 路径全量运行 + `/api/v1/health`，导出：`docs/04_development/openapi_step4_4_04.json` |
| 数据库结构（`data/database/deeptutor.sqlite3`） | **15 表 / 1 视图 / 2 触发器** | 100% 沿用原始 `schema.sql`；`PRAGMA quick_check = ok`，`user_version = 1` |
| 正式发布知识数据 | **42 知识点 / 2 先修边 / 19 原文片段 / 57 标签** | 经真实人工审核批准的单节《动手学深度学习》反向传播与 `K06→K30`、`K29→K30`；业务与运行表均 `0` |
| 工程与冒烟脚本（`scripts/`） | **22** 个脚本 | 含数据库初始化、来源下载、索引构建、图谱发布、业务/知识/队列三套独立进程重启冒烟 |
| 评测框架与数据集（`eval/`） | **9** 个定义与运行文件 | 含 10 组固定模拟画像、A–F 独立开关、固定分母评分器、绘图脚本及封存 30 题候选 |
| 独立进程与浏览器实测 | **3 套重启冒烟 + 8/8 双分辨率截图** | `smoke_business`、`smoke_knowledge`、`smoke_runs`、`verify_foundation`、Edge `1366×768` & `1920×1080` |

---

## 二、依据 SRS V1.0 与完成记录的逐项验收

### 2.1 功能需求（FR01–FR10）逐项核对

| 编号 | 功能名称 | 后端服务与持久化 | 前端页面（4.5-01 现状） | 验收判定与真实缺口 |
|---|---|---|---|---|
| **FR01** | 学习档案 | `PUT /profile`、`GET /home` 完成；严格正整数、同值不增 `rev`、改预算保历史 | 首页展示真实档案读取状态；**输入保存表单待 4.5-02** | **后端已验收 / 前端表单待补** |
| **FR02** | 初测判分 | `POST /papers`、`POST /papers/{id}/answers` 完成；15 题轮换抽题、快照判分、跳过不计错、双层防重 | 诊断页只读展示画像状态；**答题与确认交互待 4.5-02** | **后端已验收 / 正式核验题 0 道、前端待补** |
| **FR03** | 更新画像 | `mastery` 视图 + 最近有效错因/时间；未测 `answered=0` 标未知；不设永久掌握 | 诊断页真实展示 42 知识点样本量与“未知”状态 | **已实现（只读展示）** |
| **FR04** | 知识图谱 | `GET /graph`、NetworkX 先修 DAG 防环、`related` 双向、跨章允许 | 计划页展示 7 章 42 节点、已发布先修边与跨章跳转；**ECharts 可视化待 4.5-03** | **后端与跨章浏览已验收 / ECharts 待补** |
| **FR05** | 学习计划 | 逐日任务/延期、`validate_plan` 预算/当日已用时/先修/稳定任务 ID 校验、`PUT /tasks/{id}/completion` | 计划页展示当前生效计划空态与状态；**对比与任务勾选 UI 待 4.5-03** | **后端已验收 / 前端待补** |
| **FR06** | 讲义溯源 | 本地 CPU BGE + Chroma + BM25 + RRF、`GET /lessons/{id}`、`GET /chunks/{id}`、引用资格与完整性校验 | `/learn/:id` 已支持点击 19 片段实时回查标题/版本/行号/正文；**Markdown/KaTeX 渲染待 4.5-04** | **后端与原文回查已验收 / KaTeX 待补** |
| **FR07** | 练习反馈 | 核验题进 `attempt` 更新画像；未核验生成题存 `paper.items` 与 `receipt`，不入正式统计 | 暂未接入前端答题页（4.5-02/04） | **后端已验收 / 前端待补** |
| **FR08** | 动态调整 | `GET /plans/{id}` 对比、`POST /plans/{id}/decision`（`accept`/`decline` + `base_rev`/`parent` CAS） | 暂未接入前端对比与采纳按钮（4.5-03） | **后端已验收 / 前端待补** |
| **FR09** | 协作记录 | LangGraph 五角色实际轨迹、`event.detail` 结构化摘要、`GET /runs/{id}` 严格只读不重跑 | 暂未接入前端 Agent 协作事件流 UI（4.5-03） | **后端已验收 / 前端待补** |
| **FR10** | 异常恢复 | 180 秒入队计时超时、迟到结果丢弃、重启未完成 `run` 标 `interrupted`、失败不回滚成绩与旧 `active` | 五类公共状态组件 `StatePanel.vue` 已就绪（含错误码与重试） | **后端与公共状态已验收 / 业务流重试 UI 待补** |

### 2.2 SRS 验收用例（T01–T10）逐条核对

全量自动化端到端测试位于 `backend/tests/test_srs_t01_t10.py`（命令：`& ./.conda/deeptutor/python.exe -X utf8 -m pytest -c backend/pytest.ini backend/tests --basetemp .tools/pytest-step47-final -v`），**10/10 全部通过**：

| 用例 | 核心验收点 | 实测结论 | 真实边界 |
|---|---|---|---|
| **T01** | 0 分钟拒绝；60 改 30 持久化；重启旧成绩保留 | **PASS**（含 `smoke_business.py` 跨进程重启） | 隔离库与本地 HTTP 已验证；前端表单待 4.5-02 |
| **T02** | 跳过不计错；同答/换键重试仅计一次；连续两错发未见确认题 | **PASS** | 隔离合成核验题验证；正式库核验题仍 0 道 |
| **T03** | 前置环拒绝（422 `PREREQUISITE_CYCLE`）并提示节点；允许跨章选学 | **PASS** | 正式图谱仅发布 2 条先修边，其余 55 边待审 |
| **T04** | 70 分钟对 60 分钟预算显式指出超 10 分钟，单次修订后合规 | **PASS** | 确定性校验真实执行；规划草稿为隔离端口 |
| **T05** | 有效引文回原文；空库与伪造引用拒绝不生伪出处 | **PASS**（且 `/learn/K30` 浏览器实测回查成功） | 语义支持真实准确率待付费模型实测 |
| **T06** | 核验题更新正式统计；未核验题可练习不更新画像 | **PASS**（且受 SQLite `formal` 触发器硬保护） | 前端交互页待 4.5-02/04 |
| **T07** | 确认同错因→补习候选→采纳→复测答对→`resume`→采纳才切换 | **PASS** | 真实 LangGraph + RunWorker + CAS；隔离端口 |
| **T08** | 复测仍错→`basic` 候选→拒绝后原计划仍生效且可跨章 | **PASS** | 同上 |
| **T09** | 连续两轮评审不合格仅修订 1 次即停止，事件可查、旧计划保留 | **PASS** | 同上 |
| **T10** | 成绩先提交→执行超时→写锁不阻塞→迟到丢弃→重试仍计 1 次 | **PASS**（含 `smoke_runs.py` 独立进程中断恢复） | 180 秒默认入队截止已通过时钟测试，真实 LLM 耗时待实测 |

### 2.3 非功能需求、数据规模与 P1 范围核对

| 类别 | SRS 目标要求 | 当前实测状态 | 是否达标 |
|---|---|---|---|
| 桌面分辨率检查 | `1366×768` 四入口不遮挡（另查 `1920×1080`） | 无头 Edge 8/8 截图通过并已目视检查 | **骨架已达标**（业务表单页待 4.5-05 复测） |
| 提交反馈与超时 | 180 秒排队起计硬截止，重启不静默扣费 | 代码与测试全部落地；真实模型延迟待冻结 | **工程已达标 / 真实延迟待测** |
| 安全与隐私 | 密钥仅留后端 `.env`、监听 `127.0.0.1`、不落隐藏推理 | `SecretStr`、`host=127.0.0.1`、CORS 白名单、无隐藏推理日志 | **已达标** |
| 教材资料规模 | 3–5 套获准资料 | **1 节**（《动手学深度学习》反向传播，19 片段，Apache-2.0） | **未达全规模** |
| 知识点与关系 | 40–60 知识点、50–100 正式关系 | **42 知识点**、**2 条已发布先修边**（其余 55 条仍 `pending`） | **知识点达标 / 正式边未达** |
| 正式核验题库 | 80 道人工核验题 | **0 道**（导入门槛与工具已就绪，不以合成题冒充） | **未达标** |
| 30 题独立评测 | 30 题固定分母报告 Hit@5 / 正确率 / 引用有效率 | 已封存 `v1.pending.json` 未调参；**0/30 缺测**（待人工金标准与付费授权） | **未执行（缺测）** |
| 60 规划消融实验 | 10 画像 × A–F = 60 任务 | 10 画像（5 对单变量）、A–F 独立开关与 12 次隔离小样本就绪；**0/60 真实缺测** | **框架就绪 / 真实批量缺测** |
| P1 扩展项 | 登录、独立错题本、自由问答、导出、Docker | 均未纳入本轮 P0，**明确列为未交付** | **按计划未交付** |

---

## 三、系统架构与核心模块映射

### 3.1 总体分层架构

```mermaid
flowchart LR
  UI["前端 Vue 3 + TypeScript + Element Plus (127.0.0.1:5173)\n4 入口: / | /diagnosis | /plan | /learn/:id"]
  PROXY["Vite 开发代理 (/api -> 127.0.0.1:8000)"]
  API["FastAPI 接口层 (/api/v1, 共 13 路径)\nhealth | business | knowledge | runs"]
  SVC["确定性业务服务层\nProfile | Paper | Diagnosis | Plan & PlanValidation | RunService | LessonService"]
  WORKER["单机后台持久队列 RunWorker\n(SQLite 写锁外执行 + 180s 硬截止 + 迟到丢弃)"]
  GRAPH["LangGraph 5 节点编排 + Reviewer\nscheduler -> diagnosis -> planner -> tutor -> reviewer"]
  RAG["混合检索与图谱层\nCPU BGE-small-zh + ChromaDB + BM25 + RRF + NetworkX DAG"]
  LLM["DeepSeek JSON 客户端\n(allow_paid=False 默认门控, thinking=disabled)"]
  DB["SQLite 15 表 + 1 视图 + 2 触发器\n(PRAGMA foreign_keys=ON, BEGIN IMMEDIATE)"]
  FILES["版本化旁文件\nactive.json | manifest.json | approved 清单"]

  UI --> PROXY --> API
  API --> SVC --> DB
  API --> WORKER
  WORKER --> GRAPH
  GRAPH --> RAG
  GRAPH --> LLM
  RAG --> DB
  RAG --> FILES
  WORKER --> DB
```

### 3.2 LangGraph 五角色状态流转与一次共享返工

```mermaid
flowchart TD
  S["START"] --> SCH["scheduler (校验可信快照与任务分支)"]
  SCH -->|"证据不足 (adjust/resume/basic)"| E1["END (needs_input)"]
  SCH -->|"lesson 直接选学"| TUT["tutor (冻结索引召回 + 讲义草稿)"]
  SCH -->|"plan / adjust / resume / basic"| DIA["diagnosis (仅引用可信 evidence_ids)"]
  DIA -->|"action=needs_input"| E2["END (needs_input)"]
  DIA -->|"proceed"| PLN["planner (预算/先修/延期计划草稿)"]
  PLN --> TUT
  TUT --> REV["reviewer (程序预算/先修/实际召回引用 + 逐结论语义难度)"]
  REV -->|"accept -> draft_ready (进入 SAVEPOINT CAS 发布)"| E3["END (draft_ready)"]
  REV -->|"revise_plan 且 revision=0"| PLN
  REV -->|"revise_content 且 revision=0"| TUT
  REV -->|"reject / needs_input / revision>=1"| E4["END (failed / revision_exhausted)"]
```

### 3.3 真实代码模块职责索引

- **接口与启动**：`backend/app/main.py`（应用工厂与 `lifespan` 启动中断恢复）、`api/health.py`、`api/business.py`、`api/knowledge.py`、`api/runs.py`、`core/settings.py`、`core/errors.py`、`core/cors.py`。
- **持久化与确定性规则**：`db/database.py`（逐句原 DDL 初始化、`user_version=1` / `application_id` 与结构漂移防覆盖）、`repositories/common.py`（`Receipt` 幂等摘要与统一 JSON 校验）、`repositories/questions.py`、`services/profile.py`、`services/papers.py`、`services/diagnosis.py`、`services/plans.py`、`services/plan_validation.py`、`services/runs.py`。
- **知识图谱与混合检索**：`knowledge_graph/service.py`、`rag/sources.py`、`rag/chunking.py`、`rag/embedding.py`、`rag/vector.py`、`rag/ranking.py`、`rag/index.py`、`rag/retrieval.py`。
- **模型客户端与多智能体编排**：`agents/deepseek.py`、`agents/workflow.py`、`agents/role_ports.py`、`agents/reviewer.py`。
- **前端工程**：`frontend/src/types/api.ts`、`types/health.ts`、`api/client.ts`、`components/StatePanel.vue`、`router/index.ts`、`views/{Home,Diagnosis,Plan,Learn,Pending}View.vue`、`style.css`。

---

## 四、核心工程与方法创新点（严格对应已实现代码）

1. **确定性规则与生成模型解耦的“双轨防线”**
   - 判分、错因分流、预算加总、已发布先修检查与版本切换全部留在 Python 确定性服务中（`services/papers.py`、`services/plan_validation.py`）；大模型仅产结构化草稿，且在 `reviewer.py` 中程序否决（如超预算 10 分钟、缺先修）**不允许被模型的 `accept` 覆盖**。
2. **双层幂等与“答题—生成—采纳”三段独立短事务**
   - 请求层通过全表 `Receipt`（method + path + 规范化 JSON 摘要，异内容或跨路由 409）防网络重发，业务层通过 `paper` 响应记录与 `attempt(paper_id, qid)` 唯一键防换键重复计分；答题事务先提交后再异步发起生成，候选计划与讲义经 `SAVEPOINT` 原子发布并重新做 `base_rev` / `parent_plan_id` CAS 校验，且仅在用户 `POST /plans/{id}/decision(accept)` 后切换唯一 `active`。
3. **不可逆终态持久队列与重启零静默扣费保护**
   - 沿用原 `run`/`event`/`receipt` 表实现单机后台队列 `RunWorker`：入队即固化服务端可信快照与 `deadline = started + 180s`；模型等待期不持 SQLite 写锁；超时与重启中断均为不可逆终态，迟到线程结果被丢弃，重启后不自动重跑付费请求。
4. **同代版本化混合检索与“实际召回绑定”两阶段引用校验**
   - 固定官方 `bge-small-zh-v1.5` revision、CLS+L2、查询指令与冻结分词 BM25，Chroma 与 BM25 共享不可变 chunk ID 并经 RRF（k=60, top-5）融合；通过 `active.json` + `manifest.json` 原子切换版本并保留历史原文。Reviewer 绑定 Tutor 实际收到的那批召回片段，禁止评审阶段换检，再叠加逐结论 `ClaimAssessment` 语义支持与难度审查。
5. **多关系图谱语义隔离与自主跨章平衡**
   - `requires_before` 单独构成 NetworkX DAG 并在发布前整批检测环路（发现环拒绝并提示节点，保旧图）；`related` 双向展开供浏览、`applied_to` 关联应用，均不制造虚假先修阻断，兼顾路径严谨性与学生跨章选学自由。
6. **防泄漏评测与诚实分母口径体系**
   - `eval/knowledge_holdout/seal.json` 固定 30 题候选与 7 个 RAG 核心模块的 SHA-256，防止“看着评测集调参”；10 组模拟画像按 5 对单变量设计，A–F 六组严格关闭统一后处理（`uniform_postprocessing=false`），固定分母并显式处理 `N/A` 与缺测，杜绝虚构胜出。

---

## 五、实际部署复现与本机迁移记录

### 5.1 新机迁移遇到的可恢复问题与解决方式

| 问题现象 | 根因定位 | 最小范围解决方式 |
|---|---|---|
| `conda 4.5.11` 执行 `conda create --file environment-win64.lock` 报 `ParseError` | 本机既有 Anaconda 4.5 早于 `.conda` v2 归档格式 | 不触动系统 `base`/`ai_math_310`，按官方 `conda-forge` SHA-256 下载 4.71 MB 隔离二进制 `micromamba 2.10.0` 至 `.tools/micromamba/` |
| `micromamba` 使用中文路径 `--root-prefix` 解压 `.conda` 报 `Failed to open` | Windows 下 `libarchive` 处理非 ASCII 缓存路径异常 | 仅将包缓存改为纯 ASCII `--root-prefix "$env:TEMP\deeptutor_mm_root"`，环境前缀仍落在项目 `.conda/deeptutor` |
| 首次下载固定 BGE 权重出现 `ssl.SSLEOFError` | 连接 `huggingface.co` 瞬态 TLS 握手中断 | 保持完整 TLS 校验、不改原脚本，经 `curl -fsSIL` 确认可达后重试原脚本并完成全部 7 文件 SHA-256 校验 |

### 5.2 标准复现与启动命令（源码根 PowerShell）

```powershell
# 1. 创建独立 Python 3.11.18 环境并安装锁定后端依赖（若本机 Conda >= 4.7 可直接用 conda create）
& ./.tools/micromamba/Library/bin/micromamba.exe create --yes --root-prefix "$env:TEMP\deeptutor_mm_root" --prefix "$PWD\.conda\deeptutor" --file environment-win64.lock
& ./.conda/deeptutor/python.exe -m pip install --index-url https://pypi.org/simple -r backend/requirements-agents-dev.txt
& ./.conda/deeptutor/python.exe -m pip check

# 2. 准备本地配置（不覆盖已有 .env；密钥由用户在本地自行填写）与前端依赖
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
npm.cmd --prefix frontend ci --ignore-scripts --registry=https://registry.npmjs.org
npm.cmd --prefix frontend run build

# 3. 初始化数据库、校验并下载固定 BGE、构建本地索引与发布已审核图谱
& ./.conda/deeptutor/python.exe -X utf8 scripts/init_database.py
& ./.conda/deeptutor/python.exe -X utf8 scripts/fetch_knowledge_assets.py --sources data/manifests/sources.approved.json --model
& ./.conda/deeptutor/python.exe -X utf8 scripts/build_index.py data/manifests/sources.approved.json --acknowledge-reviewed
& ./.conda/deeptutor/python.exe -X utf8 scripts/publish_graph.py data/manifests/graph.approved.json --sources data/manifests/sources.approved.json --acknowledge-reviewed

# 4. 启动本地双服务（终端 1 后端 127.0.0.1:8000，终端 2 前端 127.0.0.1:5173）
& ./.conda/deeptutor/python.exe -X utf8 scripts/run_backend.py
npm.cmd --prefix frontend run dev

# 5. 全量自动化、检索与 HTTP 验证
& ./.conda/deeptutor/python.exe -X utf8 -m pytest -c backend/pytest.ini backend/tests --basetemp .tools/pytest-verify -q
& ./.conda/deeptutor/python.exe -X utf8 scripts/search_knowledge.py "反向传播为什么使用链式法则？" --concept K30
& ./.conda/deeptutor/python.exe -X utf8 scripts/verify_foundation.py --output-dir .tools/local-verification
```

---

## 六、真实限制、风险与后续收口计划

1. **真实大模型尚未付费联调（零付费实测）**：4.4-01 客户端、4.4-02~04 编排与评审均已通过隔离协议/逻辑测试，但尚未执行真实 DeepSeek 网络调用；模型在真实中文数学推导上的引用忠实度、难度判定准确率与真实响应耗时仍待授权实测。
2. **教学内容与题库规模缺口**：正式库当前为 1 节已审核教材（19 片段）、2 条已发布先修边与 **0 道人工核验题**，距离 SRS 目标（3–5 套授权资料、50–100 正式边、80 道核验题）仍有明显内容人工审核工作量；无正式核验题时无法在生产库直接完成 15 题初测。
3. **前端业务交互仍在推进中**：当前已完成 Step 4.5-01 四入口只读骨架、暖黄 Token、五类公共状态与原文回查；档案填写表单与答题提交（4.5-02）、计划对比/ECharts 图谱/Agent 协作流/采纳拒绝（4.5-03）、Markdown/KaTeX 讲义与复测分支（4.5-04）尚待实现。
4. **正式消融与独立问答处于缺测状态**：60 项真实规划消融与 30 项独立知识问答当前均为 `0` 执行（`NOT_RUN`）；按 `deepseek-flash` 官方峰时单价保守估算上限合计约 **\$0.2592**（规划 \$0.1836 + 问答 \$0.0756，建议授权硬上限 **\$0.39 USD**），且 30 题正式评测须先完成 `eval/knowledge_holdout/v1.pending.json` 逐题人工金标准核验。
5. **跨存储原子性边界**：索引发布跨 Chroma 文件目录、SQLite 与 `active.json` 指针，最后一步指针替换若异常可能残留孤立原文与一次 `rev` 递增（旧索引与旧计划仍保持可读），未夸大为跨文件/数据库单一 ACID 事务。
6. **教育有效性边界**：模拟画像与独立问答仅验证系统的工程正确性、路径约束与内容溯源质量，不能替代真实学生群体前后测教学效果评估。

### 后续收口优先级建议
- **P0-A（零费用开发）**：完成前端 4.5-02（档案表单与答题判分）→ 4.5-03（计划对比、ECharts、Agent 事件与采纳）→ 4.5-04（KaTeX 讲义与复测分支）→ 4.5-05 全交互浏览器截图验收。
- **P0-B（人工审核内容）**：按既有审核模板与导入工具补齐 80 道人工核验题、逐条审核其余 55 条候选边、扩充至 3–5 套获准教材并逐题核验 30 题独立评测金标准。
- **P0-C（授权付费实验与答辩材料）**：在 `.env` 填好 Key 并获预算授权后，依次执行 4.4-01 单次烟测（< \$0.01）→ 60 规划消融与 30 问答批量实验 → 回填真实数据更新图表、演示视频与答辩 PPT。

---

## 七、核心证据与交付物索引

- **状态与变更**：[PROJECT_STATUS.md](../../PROJECT_STATUS.md)、[CHANGELOG.md](../../CHANGELOG.md)、[DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)、[DECISIONS.md](DECISIONS.md)、[DESIGN_REVIEW.md](DESIGN_REVIEW.md)
- **阶段报告与协议**：[STEP4_4_04_REPORT.md](STEP4_4_04_REPORT.md)、[API_INCREMENT_STEP4_4_04.md](API_INCREMENT_STEP4_4_04.md)、[STEP4_5_01_REPORT.md](STEP4_5_01_REPORT.md)、[TEST_AND_EVAL_REPORT.md](TEST_AND_EVAL_REPORT.md)
- **自动化测试与实测图表**：[pytest_results.xml](evidence/step4_7/pytest_results.xml)（167 passed）、[chart_1_test_coverage.svg](evidence/step4_7/charts/chart_1_test_coverage.svg)、[chart_2_ablation_matrix.svg](evidence/step4_7/charts/chart_2_ablation_matrix.svg)
- **浏览器与 HTTP 证据**：[browser_check.json](evidence/step4_7/browser/browser_check.json)、[http_runs_smoke.json](evidence/step4_4_04/http_runs_smoke.json)、[http_healthy.json](evidence/step4_5_01/http_healthy.json)、[production_db_preservation.json](evidence/step4_4_04/production_db_preservation.json)、[openapi_step4_4_04.json](openapi_step4_4_04.json)
- **评测框架与冻结封存**：[v1.json](../../eval/planning_profiles/v1.json)、[ablation_config.v1.json](../../eval/ablation_config.v1.json)、[scorer.py](../../eval/scorer.py)、[run_ablation.py](../../eval/run_ablation.py)、[summary.json](evidence/step4_7/ablation_isolated_smoke/summary.json)、[seal.json](../../eval/knowledge_holdout/seal.json)
