# DeepTutor 交接版启动入口

本副本对应 Step 4.4-03，4.4-04 待开发。请先打开交接包根 00_请先阅读_项目交接指南.txt。下方原 README 保留阶段历史，当前开发状态以 PROJECT_STATUS.md 顶部为准。

从源码根操作，使用无 BOM 的 `environment-win64.lock` 创建独立 Conda 环境，并安装 `backend/requirements-agents-dev.txt`。原始教材与审核清单已随包，固定 BGE 权重需通过 scripts/fetch_knowledge_assets.py 重新下载。按教程重建 SQLite 和索引。scripts/start-backend.ps1 / start-frontend.ps1 是可选入口，手动启动命令见下方。

历史报告里的安装日志、绝对路径和环境清单有涉及原机器的信息，交接包仅选入安全证据。原机器 Conda 指纹对比脚本只用于原环境保护审计，新机器无需执行历史对比。交接实测以包内06报告为准。

---

# DeepTutor

基于知识图谱增强 RAG 与多智能体协同的自适应学习系统，首期以深度学习七章课程为例。企业课题 XH-202630。

目标是将学习档案、核验题判分、前置依赖、可追溯讲义和用户确认的计划调整连接起来。原型中的链式法则案例将用于验收，不作为固定业务返回值。

最新：4.4-02五角色控制流完成，125测试通过；真实模型联调仍待授权。报告见docs/04_development/STEP4_4_02_REPORT.md；完整环境使用backend/requirements-agents-dev.txt，拓扑可用scripts/workflow_topology.py导出。下文状态段为历史记录，当前以PROJECT_STATUS.md顶部为准。

## 最新：Step4.4-03待验收

用户已验收4.4-02。本轮4.4-03 Reviewer框架完成，139项测试通过（原125回归+14新增）；真实语义模型评审仍待费用授权/本地配置。预算/先修/历史约束、Tutor实际召回引用资格和逐结论语义/难度评审接合，失败共用一次返工、不改旧计划。draft_ready仍不直接发布；4.4-04持久队列尚未开始。
报告：docs/04_development/STEP4_4_03_REPORT.md。下方为历史记录，当前以此段为准。

## 当前状态

最新：用户已验收4.3，当前4.4-01客户端代码与103测试完成，真实烟测待费用授权/本地配置；LangGraph/Reviewer/队列尚未开始。详见[4.4-01报告](docs/04_development/STEP4_4_01_REPORT.md)。下文4.3数量为已验收快照。

2026-12-26：Step4.2已验收，**Step4.3检索工程与获批单节真实链路完成，等待验收**。正式19片段/2先修边，本地CPU BGE+Chroma/BM25/RRF可运行；核验题仍0，DeepSeek/Agent和完整业务UI尚未实现。教材规模及30题金标准人审仍待补。
后续进度只在 [PROJECT_STATUS.md](PROJECT_STATUS.md) 维护。

## 启动与验收（PowerShell，项目根）

当前后台服务保留供验收：前端 [学习首页](http://127.0.0.1:5173)，后端 [API文档](http://127.0.0.1:8000/api/v1/docs)。
浏览器自动化工具宿主不可用，尚未实际检查页面交互与截图；请在验收时打开首页确认“学习服务已连接”。
如果服务已退出，在两个终端分别启动：

```powershell
# 终端1：固定项目解释器，不依赖激活状态
& ./.conda/deeptutor/python.exe scripts/init_database.py
& ./.conda/deeptutor/python.exe scripts/run_backend.py
# 终端2
npm.cmd --prefix frontend run dev
```

也可使用 `./scripts/start-backend.ps1` 和 `./scripts/start-frontend.ps1`。只监听本机，端口被占用时先停止旧服务，不会静默换端口。
本轮后台进程可用 `./scripts/stop-dev.ps1` 停止（核对PID/启动时间/解释器）；自己在终端启动的服务用Ctrl+C停止。
不要为运行脚本修改全局执行策略，直接使用上面的Python/npm命令即可。

```powershell
# 全部后端测试、构建、真实HTTP验证
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests
npm.cmd --prefix frontend run build
& ./.conda/deeptutor/python.exe scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_2
& ./.conda/deeptutor/python.exe scripts/smoke_business.py
& ./.conda/deeptutor/python.exe scripts/smoke_knowledge.py
& ./.conda/deeptutor/python.exe scripts/search_knowledge.py "反向传播为什么使用链式法则？" --concept K30
& ./.conda/deeptutor/python.exe -m pip check
```

本阶段85项测试通过（含原57回归）、真实512维CPU与独立进程重开3查询一致、隔离HTTP7请求通过、TS/build通过，正式home/graph/chunks及Vite代理验证通过。health中的model仍指生成模型未启用，不反映本地Embedding就绪；不把健康200等同全系统可用。
正式库含42知识点、2获批边、19教材片段、0核验题；无预填个人档案。题量不足明确拒绝初测，合成测试题不进入正式库。其余55边仍候选。完整业务UI在4.5，当前通过Swagger/CLI验收检索与图谱。
详见 [Step4.3交付记录](docs/04_development/STEP4_3_REPORT.md)、[检索/来源协议](docs/04_development/API_INCREMENT_STEP4_3.md)、[用户人工审核记录](docs/04_development/SOURCE_REVIEW_STEP4_3.md)。既有[Step4.2](docs/04_development/STEP4_2_REPORT.md)与[Step4.1](docs/04_development/STEP4_1_REPORT.md)记录保留。

## 资料与结构

```text
./
├── 文档/                         原始 DOCX × 3、PDF × 1、ZIP × 1，只读保留
├── AGENTS.md                     后续开发约定
├── PROJECT_STATUS.md             当前进度与阻塞
├── CHANGELOG.md
├── .env.example                  无密钥的后端配置草案
├── .gitignore
├── environment.yml / environment-win64.lock.txt
├── backend/                      FastAPI、数据库/业务API、测试与Python锁文件
├── frontend/                     Vue3/TS/Vite、路由、API客户端与npm锁
├── .conda/deeptutor/              项目独立环境，Git忽略
├── scripts/                      审计、启动停止、数据库初始化/题库导入/HTTP验证
├── data/database/                本地业务SQLite库，Git忽略
└── docs/
    ├── 03_design/attachments_v1/design/   安全解压的 V1 基线
    └── 04_development/
        ├── TAKEOVER_REPORT.md
        ├── DESIGN_REVIEW.md
        ├── DEVELOPMENT_PLAN.md
        ├── DECISIONS.md
        ├── LEARNING_NOTES.md
        ├── ENVIRONMENT.md
        ├── DEPENDENCIES.md
        └── evidence/             原文提取、哈希、检查结果、PDF 全页图与链接
```

`.tools/pdf_review/` 是本轮隔离的 PDF 阅读工具，非项目依赖；安装包约 18.4 MB，没有修改现有 Conda 环境。
数据库、题库、图谱与检索服务目录已建立；Agent目录将在4.4按需建立。初始化脚本可重复执行，只校验已有库，不清空数据；不自动升级陌生或未来版本。

## 架构与流程

Vue 3 / TypeScript / Element Plus / ECharts → FastAPI / Pydantic → SQLite。
生成路径由 LangGraph 调度 Diagnosis、Planner、Tutor、Reviewer，DeepSeek 提供生成；确定性判分与约束留在 Python。
Tutor 使用中文 Embedding + ChromaDB 与 BM25，经 RRF 融合；NetworkX 只用先修边约束学习顺序。

拟演示：保存 K30 反向传播目标和 60 分钟预算 → 初测 → 同考点两错 → 未见确认题 → 相同错因才补习 → 70 分钟草案评审修订 → 用户采纳/拒绝 → 复测通过/未通过 → 对比与保留历史。

## 接管检查复现

以下只用 Python 标准库，不启动业务、不调用 API：

```powershell
python -X utf8 docs/03_design/attachments_v1/design/check.py
python -X utf8 scripts/audit_design.py
```

本轮结果为 `OK 42 concepts 57 edges 12 paths`，以及 15 个内存数据库探针与预期相符；其中部分探针专门证实 DDL 未覆盖的业务约束，并非系统验收通过。
PDF 渲染使用隔离 PyMuPDF 1.26.7；图像、全文和 76 个内部链接保存在 evidence/prototype/。

## 环境复现与密钥

已创建独立Conda prefix `.conda/deeptutor`，实际Python3.11.18。默认python可能仍是系统3.14，不要直接用它安装后端依赖。可选激活命令为 `conda activate ./.conda/deeptutor`。
如需在另一Windows机器重建，先检查下载来源/体积和目标目录（已有环境不要重复覆盖），可使用精确包锁：

```powershell
conda create --prefix .conda/deeptutor --file environment-win64.lock
& ./.conda/deeptutor/python.exe -m pip install --index-url https://pypi.org/simple -r backend/requirements-agents-dev.txt
npm.cmd --prefix frontend ci --ignore-scripts --registry=https://registry.npmjs.org
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
```

`environment.yml`保留跨机器3.11意图，`environment-win64.lock.txt`固定本轮Conda构建；后端运行锁16包/开发锁25包，前端package-lock固定实际解析。创建时libmamba解算异常，用单次classic成功，未改全局配置。网络受限时仅对当前命令调整连接方式，不关闭TLS验证。
已创建项目根 `.env`，密钥为空，不要再次覆盖。后续模型联调时仅在 `.env` 的 `DEEPSEEK_API_KEY=` 后本地填写密钥，模型ID到Step4.4核对；本阶段即使填写也不会调用模型。不要放入VITE_变量、聊天或Git。
Step4.3额外RAG精确锁为运行89包/开发95包，包含Windows CPython3.11 CPU Torch官方wheel及SHA-256；4.1最小Web锁不变。原始来源与模型均Git忽略，在新机器按固定清单复现（先核对约96.4MB模型及单节下载范围）：

```powershell
& ./.conda/deeptutor/python.exe scripts/fetch_knowledge_assets.py --sources data/manifests/sources.approved.json --model
& ./.conda/deeptutor/python.exe scripts/init_database.py
& ./.conda/deeptutor/python.exe scripts/build_index.py data/manifests/sources.approved.json --acknowledge-reviewed
& ./.conda/deeptutor/python.exe scripts/publish_graph.py data/manifests/graph.approved.json --sources data/manifests/sources.approved.json --acknowledge-reviewed
```

以上approved记录来自本次用户真实核验，保留原记录；新增资料/关系须单独真实审核，不能复制审核字段扩范围。原始单节、LICENSE与作者/版本/变更说明均保留。30题候选在eval/knowledge_holdout封存，尚非经人工核验的正式金标准，未运行独立评测。
依赖计划见 [DEPENDENCIES.md](docs/04_development/DEPENDENCIES.md)，阶段任务与验收见 [DEVELOPMENT_PLAN.md](docs/04_development/DEVELOPMENT_PLAN.md)。
