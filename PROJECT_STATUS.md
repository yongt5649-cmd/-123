# DeepTutor 项目状态

最近更新：2026-12-26（Asia/Hong_Kong）。本文件是开发进度的唯一主要记录。

## 最新：实测版《项目结项报告》已落盘（基于 167 项测试、双分辨率浏览器与真实数据）

已依据 SRS V1.0 与全仓实测完成记录编写正式《DeepTutor 项目结项报告》（[FINAL_CLOSURE_REPORT.md](docs/04_development/FINAL_CLOSURE_REPORT.md)），逐项核对 FR01–FR10、T01–T10、非功能与数据规模目标，系统整理分层架构与 LangGraph 状态图、6 项工程创新点、新机实际部署与迁移修复方案及 6 项真实限制（含零付费实测、0 核验题、单节资料/2 边、前端 4.5-02~04 待补及 60 规划/30 问答缺测状态）。演示视频与答辩 PPT 仍待后续补齐。下方为历史记录，当前以此段为准。

## SRS T01–T10 验收套件、双分辨率浏览器实测与消融评测框架完成（真实付费批量待授权）

1. **SRS T01–T10 端到端自动化与全量回归**：新增 `backend/tests/test_srs_t01_t10.py`（逐条覆盖 T01–T10 与 `eval/knowledge_holdout/seal.json` 8 项冻结哈希断言）及 `backend/tests/test_eval_harness.py`，全量 **`167 passed in 13.74s`**（0 失败，XML 存 `docs/04_development/evidence/step4_7/pytest_results.xml`）。
2. **双分辨率真实浏览器与独立进程 HTTP 验证**：使用无头 Edge 在 `1366×768` 与 `1920×1080` 实测四个实时路由（`/`、`/diagnosis`、`/plan`、`/learn/K30`），8/8 截图与 DOM 内容匹配、零错误横幅并已目视核查（`docs/04_development/evidence/step4_7/browser/`）；独立进程冒烟 `smoke_business.py`、`smoke_knowledge.py`、`smoke_runs.py` 与 `verify_foundation.py` 全通过。
3. **固定 10 画像（5 对单变量对照）、A–F 独立开关框架、隔离小样本与费用估算**：建立 `eval/planning_profiles/v1.json`、`eval/ablation_config.v1.json`、`eval/scorer.py`、`eval/run_ablation.py`、`eval/generate_charts.py`。运行 12 次零付费隔离小样本（P02/P04 × A–F）验证开关独立性、N/A 分母与原样落盘；`eval/knowledge_holdout/v1.pending.json` 保持只读未调参。全部 60 项真实规划任务与 30 项独立问答任务如实标为 **`NOT_RUN / 缺测`**；基于真实证据生成 2 张 SVG 图表与完整评测报告 [TEST_AND_EVAL_REPORT.md](docs/04_development/TEST_AND_EVAL_REPORT.md)。
4. **待授权与未完成边界**：真实付费批量（60 规划 + 30 问答）按 `deepseek-flash` 峰时保守上限约 **\$0.2592**（建议硬上限 \$0.39），待本地填 Key、逐题人工核验 30 题金标准并获单独授权；前端 4.5-02~04 交互页与 80 核验题/教材扩充仍待推进。下方为历史记录，当前以此段为准。

## Step4.5-01完成待验收（含4.4-04独立进程冒烟补齐）

1. **4.4-04 独立进程冒烟补齐**：新增并运行 `scripts/smoke_runs.py`（隔离库、零付费），实测验证真实 OS 子进程启动时遗留 `queued` 标为 `interrupted`、POST 202/同键幂等/异内容 409、默认 `allow_paid=False` 零网络拦截及进程重启后历史终态保留（证据 `docs/04_development/evidence/step4_4_04/http_runs_smoke.json`）；全量回归 `smoke_business.py`、`smoke_knowledge.py`、`audit_design.py`、`workflow_topology.py` 及 `152 passed in 11.67s` 全通过。
2. **4.5-01 前端四入口骨架与公共状态完成**：新增 `frontend/src/types/api.ts`、`frontend/src/components/StatePanel.vue`、`DiagnosisView.vue`、`PlanView.vue`、`LearnView.vue`，扩展 `frontend/src/api/client.ts`（12 接口强类型封装与 `Idempotency-Key`）、`HomeView.vue`、`router/index.ts` 与 `style.css` 暖黄设计 Token。四入口全部接真实只读 API（`/health`、`/home`、`/graph`、`/chunks/{id}`），无伪造数据。`vue-tsc && vite build` 474 ms 通过，实时 Vite 四路由与 6 个核心模块全 200，`verify_foundation.py` 全 200。
3. **未验证与待授权边界**：尚未执行浏览器自动化点击与双分辨率截图（4.5-05）；4.5-02~04 交互表单/图谱 ECharts/KaTeX 尚未实现；真实 DeepSeek 烟测与语义联调仍待单独费用授权与本地 Key；正式核验题 0、单节 19 片段/2 边及 30 题人审缺口不变。
报告：[STEP4_5_01_REPORT.md](docs/04_development/STEP4_5_01_REPORT.md)；证据：`docs/04_development/evidence/step4_5_01/`。下一可执行代码任务：**Step 4.5-02**（首页档案表单、能力诊断与答题交互）。下方为历史记录，当前以此段为准。

## Step4.4-04待验收

4.4-04 持久生成队列与剩余 3 条原契约路径（`POST /runs` 202、只读 `GET /runs/{id}`、只读 `GET /lessons/{id}`）已实现并完成隔离验证，**152 passed in 11.75s**（原 139 项全量回归 + 13 项 4.4-04 新增测试）。至此原 OpenAPI 12 条路径（加 `/health` 共 13 条）全部上线运行。
本轮未修改 `schema.sql`、`openapi.json`、`workflow.py`、`reviewer.py`、`plans.py` 及既有模块；支持入队服务端可信快照、单机后台 worker 原子领取并在事务外运行 `reviewed_ports`/`invoke_workflow`、入队起计 180 秒超时、重启中断（零静默付费重跑）、迟到结果丢弃、`SAVEPOINT` 原子发布候选计划与讲义/引文、发布前 `base_rev`/父版本重新 CAS 与旧 `active`/已交成绩保护。默认 `allow_paid=False`，零付费调用。
实时本地服务重启并通过 `verify_foundation.py`（全链路 200）、代理 404/200 检查、前端构建、`pip check` 及生产 SQLite 保全检查（`quick_check=ok`，业务/运行表全 0）。真实 DeepSeek 烟测与语义联调仍待费用授权/本地配置；正式核验题 0、单节 19 片段/2 边及 30 题人审缺口不变。
报告：[STEP4_4_04_REPORT.md](docs/04_development/STEP4_4_04_REPORT.md)；协议：[API_INCREMENT_STEP4_4_04.md](docs/04_development/API_INCREMENT_STEP4_4_04.md)；证据：`docs/04_development/evidence/step4_4_04/`。下一代码任务为 **Step 4.5-01**（前端四入口骨架与状态）或获授权后执行 4.4 真实模型烟测/联调。下方为历史记录，当前以此段为准。

## 交接快照

交接副本在新建 Windows Conda 环境和全新 npm 安装中重新验证，139项 pytest 通过。发布单节、2边并检查了本地 CPU 检索与真实 HTTP。开发停止于4.4-03，首个未实现代码任务4.4-04。真实 DeepSeek 烟测仍待授权，正式核验题0。原项目 Git 无提交，已从实际文件复制开发结果。完整证据在交接包06目录。

## 最新：Step4.4-03待验收

用户已验收4.4-02。本轮4.4-03 Reviewer框架完成，139项测试通过（原125回归+14新增）；真实语义模型评审仍待费用授权/本地配置。预算/先修/历史约束、Tutor实际召回引用资格和逐结论语义/难度评审接合，失败共用一次返工、不改旧计划。draft_ready仍不直接发布；4.4-04持久队列尚未开始。
报告：docs/04_development/STEP4_4_03_REPORT.md。下方为历史记录，当前以此段为准。

## 当前：Step4.4-02控制流待验收

用户已验收4.4-01代码并授权下一子阶段。4.4-02真实LangGraph控制流及DeepSeek端口接线完成；125项隔离/回归测试通过，真实付费烟测与联调仍待单独授权/本地配置。4.4-03完整Reviewer与4.4-04持久队列未完成，不将草稿或Mock结果标成生产ready。

报告：docs/04_development/STEP4_4_02_REPORT.md。依赖wheel约3.62MB、17新包；原项目包版本/7旧环境/原件/冻结检索未变；无真实付费调用、无生产run/event/计划写入。下一步4.4-03，01真实烟测仍保留待办。以下为历史快照。

## Step4.4-01 当前进展（2026-12-26）

用户已验收4.3并授权下一子阶段。按计划先执行4.4-01；DeepSeek单次JSON客户端与103项测试完成（含原85回归），真实小样本尚待费用授权/本地配置，不能标为全部验收。尚未开始4.4-02 LangGraph、4.4-03 Reviewer或4.4-04队列。
新增客户端只在显式授权时调用官方端点，不自动重试；空白/截断/Schema/HTTP/超时/网络/用量异常分类，不记录隐藏推理或密钥。无新增依赖、无付费请求，无DDL/API/冻结检索算法改动。
报告：docs/04_development/STEP4_4_01_REPORT.md；证据：evidence/step4_4_01。下一步取得单次费用授权并核对本地配置，运行真实烟测；通过后再推进4.4-02。本轮等待代码验收与单次烟测授权，不把Mock当真实模型结果。

## 上一阶段归档状态

Step1–3、Step4.0、Step4.1、Step4.2已由用户确认。**Step4.3工程实现与获批单节真实链路完成、测试通过，等待验收；尚未开始Step4.4。** 教材全规模、其余关系及30题金标准逐题人审仍未完成。
本机前后端服务保留供验收：前端http://127.0.0.1:5173，Swagger http://127.0.0.1:8000/api/v1/docs。服务退出后按README重启。

## Step4.3 已完成与实测

- 用户另明确批准1GB内CPU资源下载；实际207579268字节wheel+96405251字节模型=303984519字节（约304MB），只安装项目环境，不装CUDA、不改全局配置。
- BGE官方bge-small-zh-v1.5固定revision、本地safetensors、CPU Torch2.9.1+cpu；Chroma1.5.9/BM25/RRF/NetworkX3.4.2就绪。RAG运行/开发精确锁89/95包，原4.1基础锁保留。
- 用户在审核包中实际人工核验《前向传播、反向传播和计算图》单节及K06→K30、K29→K30两条先修，真实记录在approved清单与human_approval.json；19片段/57标签/2边已正式发布。其余55条不发布。
- 来源/许可/版本/位置/哈希/作者清单、Markdown完整公式/代码分块、稳定ID、索引manifest、文件发布锁、原子指针/失败保旧、历史片段回查均实现。
- 同代向量/BM25共享ID，按考点/章节筛选、各10条召回、RRF k=60融合最多5条；引用要求本次最终召回且原文一致。语义支持审核仍在4.4。
- graph/chunks新增原契约2路径，共10运行路径；图谱42点可跨章浏览、related双向、仅先修DAG、环拒绝保旧版、递归先修/路径。当前已发布K30顺序K06、K29、K30，非完整课程闭包。
- **85 passed in 11.94s**，含原57项回归；真实512维CPU/19块、独立新进程重开后3开发查询排序一致；7次隔离真实HTTP请求通过。
- 正式home/graph/有效chunk直连与前端代理200，无效chunk404；数据库quick_check=ok；重复初始化/索引/图谱发布不变更。前端TS/build通过，源码/原产物名不变，基础通信通过。
- 7既有Conda环境指纹、5原件及原解压附件字节均未变。没有付费API调用、生产Agent事件或虚构教学结果；未预填档案、试卷或计划。
- 30题候选含AI参考答案/固定原文行号，在检索参数冻结后封存，未调参、未评测；仅单节且尚未经人工逐题审核，不能称正式金标准或完整课程独立评测。

报告：[STEP4_3_REPORT.md](docs/04_development/STEP4_3_REPORT.md)。协议：[API_INCREMENT_STEP4_3.md](docs/04_development/API_INCREMENT_STEP4_3.md)。审核：[SOURCE_REVIEW_STEP4_3.md](docs/04_development/SOURCE_REVIEW_STEP4_3.md)。证据：[step4_3](docs/04_development/evidence/step4_3)。

## Step4.2 已验收基础（以下数量为当时快照）

- 沿用原15表、1视图、2触发器，正式SQLite库显式初始化到`data/database/deeptutor.sqlite3`；42知识点，0已发布关系，0题目；没有预填用户档案。
- 初始化可重复、可并发；逐连接开启外键，BEGIN IMMEDIATE短写事务；拒绝陌生库、未知版本及结构漂移，保留原数据。
- 新增原契约内7条业务路径：档案、首页、取卷、答题、计划对比、采纳/拒绝、任务完成。加原health共8条运行路径；原契约其余5条暂未实现。
- 题目导入要求结构校验；核验题要求审核来源/人/时间并显式确认，不把AI自检冒充人工审核。试卷完整快照、未见确认/复测、题量不足明示、不提前泄漏答案。
- 正式答题与非正式练习反馈隔离；双层防重、换键不重计、异答409；跳过不计错/分母、不打断有效两错；确认/复测优先分流。
- 候选计划内部持久化、预算与已发布先修约束；采纳校验base_rev/parent，原子切换唯一active；拒绝/失败保旧版；完成记录与稳定任务ID跨版本保留。
- **57 passed in 4.48s**，含原6项基础回归、数据库/判分/计划/并发/事务回滚/原契约成功响应形状检查。后者是针对本阶段的形状断言，不是完整OpenAPI验证器。
- **真实HTTP 10次请求通过**；隔离服务实际重启后档案、练习反馈及幂等仍可恢复。正式服务home直连/代理200，health/文档/前端资源200。
- 前端类型检查与生产构建通过；源码不变。pip check通过；本阶段无新增依赖、无模型下载/付费调用；原7个环境包元数据与5份原件哈希不变。

报告：[STEP4_2_REPORT.md](docs/04_development/STEP4_2_REPORT.md)。协议与JSON结构：[API_INCREMENT_STEP4_2.md](docs/04_development/API_INCREMENT_STEP4_2.md)。证据：[step4_2](docs/04_development/evidence/step4_2)。

## 已验收基础

Step4.0完成五份资料接管、DOCX提取、PDF10页检查/76页内链接、ZIP安全解压、原SQL/12路径/42点57候选边审计、15数据库探针及设计缺口记录。原件和附件基线未改动。
Step4.1完成项目独立Conda Python3.11.18、最小Web依赖与锁、FastAPI健康/配置/统一错误/CORS、Vue3/TS/Vite/ElementPlus/Router/Axios基础页、真实代理离线/重启通信及启动停止脚本。用户已验收；本助手未补称执行浏览器UI自动化。

## 未完成与真实限制

- **正式核验题0，保存档案后初测会明确返回题库不足，完整正式测评流程尚不可用。** 确认卷还要求先满足两错条件。57测试使用隔离合成夹具，不证明题目已人工审核。要求的80核验题仍缺。
- 目前仅获批1节、2边；其余55边待逐条教学审核，整章/3–5套教材与50–100正式边目标未达。不能声称已覆盖完整课程前置。用户此次审核不扩及核验题或30题参考答案。
- 已有本地CPU Embedding/索引/引用资格回查；LangGraph/DeepSeek生成、Reviewer、队列/真实生成超时未实现。CPU Torch已验证，新环境CUDA未安装/未验证。
- 计划测试候选由隔离夹具构造；正式库没有伪造run/Agent事件，也没有开放任意计划写入API。
- T01/T02/T06基础业务、T03图谱服务与T05引用资格基础已覆盖；T07/T08仅分流与版本存储。T04/T09/T10真实生成及完整UI/语义引用审核仍待后续，不是T01–T10全验收。
- 前端仍为基础页，完整档案/答题/计划UI在4.5；本阶段Swagger可验收API。未执行浏览器交互、响应式截图或完整E2E；原浏览器工具宿主故障未在本阶段修复。
- 30题已封存候选参考答案/行号但待金标准人审，尚无正式Hit@5/答案正确率/引用有效率；10画像/A–F正式实验及真实学生效果数据未完成。

## 环境与已知问题

Windows11；项目解释器`.conda/deeptutor/python.exe`，Python3.11.18；SQLite3.55.0。Node24.18.1、npm11.16.0、Conda25.11.1为4.1实测基线；未修改系统或全局配置。
默认python可能是3.14.6，base3.13.9、dl3.10.22保持原样。不要在旧环境安装项目依赖。创建项目环境时libmamba异常，单次classic解决；Starlette测试使用httpx2适配。
Git已初始化但无提交/推送；仅本次命令safe.directory，不设置全局信任。服务由项目进程记录核对PID/启动时间/解释器后停止。
设计审查D02/03/04/06/07/08/09及D05服务层保护已落地；D10/13图谱与索引旁文件已落地，D11/12 Agent部分待4.4。细节与局限见DESIGN_REVIEW、DECISIONS及API增量。
立项六天为总工期，当前不承诺全规模内容/实验已具备；缺项如实保留，不降低P0验收数量。

## 下一阶段与待验收

本轮停在Step4.3，等待工程及当前单节链路验收。可查看85测试日志、真实CPU/重启/HTTP证据、Swagger graph/chunks和正式CLI检索；不要将仅19块/2边视为内容数量达标。
下一开发阶段4.4：DeepSeek客户端、LangGraph五角色、Reviewer一次返工及持久run队列。先核对模型ID/费用，Key仅本地填写，小样本调用需获费用授权；本轮不索取密钥、不调用付费API。教材扩充、其余关系/80核验题、30题金标准逐题审核继续待办，不以进入4.4代替这些验收项。
