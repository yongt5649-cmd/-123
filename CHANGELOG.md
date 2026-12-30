# 变更记录

## Step4.8-02（部分）实测版项目结项报告

- 依据 SRS V1.0、全仓只读指标核查（39 后端模块 / 14 测试文件 167 passed / 13 前端文件 / 13 在线接口 / 8/8 双分辨率浏览器截图 / 8/8 封存哈希未变 / 生产库 quick_check=ok）与阶段证据，编写并落盘 [FINAL_CLOSURE_REPORT.md](docs/04_development/FINAL_CLOSURE_REPORT.md)。
- 逐项核对 FR01–FR10、T01–T10、数据规模与 P1 未交付边界，整理系统架构图、工程创新点、Windows 实际部署与迁移修复及待授权费用/收口清单；未编造任何真实模型或教学效果数据，演示视频与答辩 PPT 仍待后续。

## Step4.7-01~03（隔离验证与框架）SRS T01–T10 套件、双分辨率浏览器实测与消融评测报告

- 新增 `backend/tests/test_srs_t01_t10.py`（逐条覆盖 SRS T01–T10 端到端集成与 `seal.json` 8 项冻结哈希校验）和 `backend/tests/test_eval_harness.py`，全量 `167 passed in 13.74s`。
- 完成无头 Edge 双分辨率（`1366×768` & `1920×1080`）四入口渲染、DOM 核验与 8 张实测截图（已目视核查）。
- 落地固定 10 模拟画像（5 对单变量对照 `eval/planning_profiles/v1.json`）、A–F 独立开关配置（`eval/ablation_config.v1.json`）、固定分母/N/A 评分器（`eval/scorer.py`）、消融运行器（`eval/run_ablation.py`）与实测数据 SVG 绘图脚本（`eval/generate_charts.py`）。
- 运行零付费隔离小样本（12 次）并将全部 60 项真实规划与 30 项独立问答标为 `NOT_RUN`（缺测），给出 `deepseek-flash` 峰时保守上限 \$0.2592 的批量费用估算，输出 [TEST_AND_EVAL_REPORT.md](docs/04_development/TEST_AND_EVAL_REPORT.md)；`eval/knowledge_holdout/v1.pending.json` 未调参未改动。

## Step4.5-01 前端四入口骨架与公共状态（含 4.4-04 独立进程重启冒烟）

- 补齐 4.4-04 独立 OS 进程真实 HTTP 与重启中断冒烟脚本 `scripts/smoke_runs.py`（隔离库、零付费），全量回归 `smoke_business.py`、`smoke_knowledge.py`、`audit_design.py` 及 `152 passed in 11.67s` 通过；同步 `AGENTS.md` 顶部状态。
- 完成 Step 4.5-01：新增 12 接口 TypeScript 契约类型与强类型 Axios 客户端封装、暖黄设计 Token、五类公共状态组件 `StatePanel.vue` 及 `/`、`/diagnosis`、`/plan`、`/learn/:id` 四个真实业务入口页（只读接入 `/health`、`/home`、`/graph`、`/chunks/{id}`，无硬编码示例答案）。
- `vue-tsc && vite build` 474 ms 通过，实时 Vite 四路由及 `verify_foundation.py` 全 200；无新增依赖、零付费调用，浏览器截图与 4.5-02~04 业务交互留待后续。

## Step4.4-04 持久队列与发布接口

- 沿用原 `run`/`event`/`receipt`/`plan`/`lesson`/`citation` 表（不改 DDL、不重写既有 `workflow.py`/`reviewer.py`/`plans.py`），实现 `POST /runs`（202 + `Idempotency-Key` 幂等回执）、只读 `GET /runs/{id}` 与只读 `GET /lessons/{id}`，原契约 12 条路径全部上线（含 `/health` 共 13 条）。
- 实现入队服务端可信快照、单机后台 worker 原子领取并在写锁外运行 `reviewed_ports` + `invoke_workflow`、入队起计 180 秒超时、服务重启将未完成任务标为 `interrupted`（不静默重跑）、迟到结果严格丢弃、`SAVEPOINT` 原子发布候选计划与讲义/引文、发布前 `base_rev`/父版本重新 CAS 与旧 `active`/已交成绩保护。
- 152 passed in 11.75s（含原 139 回归 + 13 项并发/幂等/超时/迟到/重启/回滚/T09/T10/讲义完整性测试）；默认 `allow_paid=False` 零付费调用，无新增依赖；实时本地双服务 `verify_foundation.py`、前端构建、`pip check` 及原设计 `check.py` 通过，生产库无伪造数据。

## 交接 V1.0

只在副本补充迁移文档、无BOM机器锁和Windows脚本编码，重新安装和验证。业务源码保持原样。

## Step4.4-03 Reviewer校验

- 新增确定性计划校验+固定召回引用资格+逐结论语义/难度评审门槛，接合共用一次修订控制流；草稿不自动发布。
- 139测试通过（含125回归）；70对60差10、缺先修/伪引用/错版/漏审/过期拒绝、失败保有效计划与完成历史均验证。
- 无新增依赖/付费调用/DDL或冻结检索改动；旧环境/原件检查不变，服务恢复后HTTP代理200。真实语义评审与持久队列仍未完成。

## Step4.4-02 五角色控制流

- 新增StateGraph五节点/共享状态/条件边、证据早停、单次共用返工计数、实际执行事件与DeepSeek JSON端口。草稿不自动发布，禁云追踪/自动模型重试。
- 125测试通过（含103回归）；17新依赖约3.62MB、旧包/旧环境/冻结文件不变，新增110/113包锁；无付费调用。HTTP服务退出后安全恢复并验证；不声称完整Reviewer、队列或真实LLM联调已完成。

## 2026-12-26 — Step4.4-01客户端（真实烟测待授权）

- 使用已有HTTPX实现官方HTTPS单次JSON调用、授权前置、严格Schema、空白/截断/HTTP/网络/超时/Token分类；无自动重试、无隐藏推理日志。
- 增加隔离协议测试和显式付费烟测CLI，103测试通过（含原85回归）；未真实调用、未新增依赖、未改DDL或检索冻结代码。
- 官方核对当前deepseek-flash、JSON及思考开关，提供单次低于US$0.01保守预算；真实验证待用户授权/本地配置，不标全完成。

## 2026-12-26 — Step 4.3 来源、图谱与混合检索

- 用户验收4.2并授权4.3；另批准1GB内CPU资源下载，实际wheel+模型约304MB，只安装本项目环境；7既有环境、原5文件和解压附件均不变。
- 新增来源/许可/审核清单、完整Markdown公式代码分块、固定BGE本地CPU推理、Chroma持久化、BM25与10/10/k60/top5 RRF、同代manifest、原子索引指针与失败保旧。
- 用户真实人工核验单节及K06→K30、K29→K30后发布19片段/2边；其余55边保持候选，题库仍0；不预填档案/成绩/Agent事件。
- 新增graph/chunks原契约2接口（运行共10路径）、NetworkX仅先修DAG、环整批拒绝、related双向、递归先修/路径、引用资格与原文完整性检查。
- 85 passed in 11.94s，含原57回归；真实512维CPU、独立进程重开3查询排序一致、7请求隔离HTTP通过，正式直连/代理及构建通过。
- 增加下载复现/预览/审核发布/检索CLI、89/95包RAG精确锁、报告/协议与原理笔记；封存30题候选参考答案与行号，未用来调参或评测，金标准人审待补。
- 修复Windows测试换行哈希及辅助重启脚本JSON数组包装；保留早期失败日志。没有CUDA、DeepSeek付费调用、正式独立评测或浏览器E2E。工程/单节链路待验收，4.4未开始，内容数量缺口保留。

## 2026-12-26 — Step 4.2 数据库与基础业务

- 用户验收4.1后推进4.2；保留原架构与SQL基线，显式初始化15表/1视图/2触发器，导入42知识点；0发布边/0核验题，不预填个人档案。
- 新增档案、首页、取卷/快照、正式判分、非正式反馈、诊断分流、计划对比/采纳/拒绝与任务完成7条业务路径；原GET只读，响应不提前泄漏标准答案。
- 增加严格JSON模型、幂等回执、换键业务防重、短事务回滚、base_rev/parent CAS、稳定任务历史与学习日预算校验；数据库初始化幂等与版本/漂移保护。
- 新增题库导入与独立进程HTTP冒烟工具；合成核验夹具仅临时测试库，生产没有伪造Agent事件。
- 57 passed in 4.48s；10请求真实HTTP及实际重启恢复通过；前端类型/build与基础代理通信回归通过；pip check通过。
- 无依赖安装/模型下载/付费调用；7既有环境及5原件保护复核通过。更新状态、协议增量、报告、决策和学习笔记；等待4.2验收，不进入4.3。
- 正式题库/授权教材/发布图谱仍缺；未实现RAG/Agent/业务UI或T01–T10全验收，不用隔离测试替代真实教学证据。

## 2026-12-26 — Step 4.1 工程初始化

- 创建项目内独立Conda Python3.11.18环境与缓存；原7个环境包元数据指纹一致。classic替代本次异常的libmamba解算，未改全局配置。
- 增加FastAPI健康/文档、UTF-8根.env配置、SecretStr、统一错误/CORS与6个基础测试；最终6 passed无警告。
- 初始化Vue3/TS/Vite/ElementPlus/Router/Axios，基础中文首页与真实健康请求/重试状态，其余入口标为未开放；TS/build通过。
- 使用httpx2匹配当前Starlette测试适配，移除项目环境旧httpx/httpcore；锁定Python闭包、Conda构建和npm完整依赖。
- 验证真实前端代理502→后端启动200、API文档/Schema/模块资源200、正确重启后仍200；保存失败与最终验证日志。
- 初始化Git与忽略规则；增加启动/停止/HTTP检查脚本、Step4.1接口增量/报告，更新开发记录。
- 浏览器访问宿主/原生管道不可用，未进行UI交互/尺寸/截图验证；等待用户验收，不进入4.2。

## 2026-12-26 — Step 4.0 接管

- 保留原始三份 DOCX、PDF 和 ZIP，建立大小与 SHA-256 清单。
- 独立安全解压附件 V1；提取 DOCX 正文与嵌图、PDF 全文/全部页图/76 个内部链接。
- 审阅并执行附件自检，发现 Windows 默认编码问题，采用 `-X utf8`，不修改基线脚本。
- 增加标准库审计脚本；核对 15 表/1 视图/12 路径/42 节点/57 边；记录 15 个数据库探针与服务约束缺口。
- 核查 Windows、CPU、内存、GPU、工具链、Conda 与网络情况；通过官方元数据识别最新 NetworkX 与 Python 3.11 冲突。
- 创建开发约定、状态、README、决策、学习笔记、详细计划、设计审查、依赖建议、环境记录与接管报告。
- 添加不含密钥的配置模板与 Git 忽略规则。未启动 Step 4.1、未修改原设计、未运行模型或正式实验。
