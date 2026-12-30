# DeepTutor 开发约定

## 最新：T01–T10 套件、双分辨率浏览器实测与消融评测框架完成（真实付费批量缺测待授权）

已完成 4.4-04 持久队列与 12 条原契约路径、4.5-01 前端四入口只读骨架、SRS T01–T10 端到端集成套件（167 passed）、无头 Edge 双分辨率（1366×768 & 1920×1080）8 张实测截图，以及固定 10 画像（5 对单变量对照）、A–F 独立开关消融框架、隔离小样本（12 次）与实测图表/评测报告（`docs/04_development/TEST_AND_EVAL_REPORT.md`）。`eval/knowledge_holdout/v1.pending.json` 哈希未变、未参与调参；真实 60 规划与 30 问答全部标缺测（`NOT_RUN`），等待本地填 Key、人工核验金标准与费用授权（峰时保守上限约 \$0.2592）。下方为历史记录，当前以此段为准。

## 历史：Step4.4-04与Step4.5-01完成待验收

已完成 4.4-04 持久队列与剩余 3 条原契约路径（原 OpenAPI 12 条路径全量上线，152 项 pytest 通过，补齐独立进程重启冒烟 `scripts/smoke_runs.py`），并继续完成了 4.5-01 前端四入口真实路由、暖黄设计 Token、12 接口类型/客户端封装与五类公共状态组件（`vue-tsc && vite build` 474 ms 通过，零新增依赖、零付费调用）。真实 DeepSeek 烟测与语义联调仍待单独费用授权与本地 `.env` 填写。
报告：`docs/04_development/STEP4_4_04_REPORT.md`、`docs/04_development/STEP4_5_01_REPORT.md`。下方为历史记录，当前以此段为准。

## 历史：Step4.4-03待验收

用户已验收4.4-02。本轮4.4-03 Reviewer框架完成，139项测试通过（原125回归+14新增）；真实语义模型评审仍待费用授权/本地配置。预算/先修/历史约束、Tutor实际召回引用资格和逐结论语义/难度评审接合，失败共用一次返工、不改旧计划。draft_ready仍不直接发布；4.4-04持久队列尚未开始。
报告：docs/04_development/STEP4_4_03_REPORT.md。下方为历史记录，当前以此段为准。

## 当前阶段增量

用户已验收4.4-01代码并授权下一子阶段。4.4-02真实LangGraph控制流及DeepSeek端口接线完成；125项隔离/回归测试通过，真实付费烟测与联调仍待单独授权/本地配置。4.4-03完整Reviewer与4.4-04持久队列未完成，不将草稿或Mock结果标成生产ready。
五节点仅内部草稿编排，不启用HTTP生成入口。draft_ready不是可发布候选；须接入4.4-03全部校验和4.4-04可信快照/持久队列后才能发布。真实费用授权缺失不能用阶段验收代替。

## 项目与当前边界

XH-202630，深度学习课程自适应学习网站。单机、单学习档案；七章课程；Vue 3 + FastAPI + SQLite + DeepSeek + LangGraph + 本地中文 Embedding + ChromaDB/BM25/RRF + NetworkX。
与用户全程中文交流，代码命名使用规范英文。优先讲清关键设计和验证证据。
**当前用户已验收Step4.3并授权下一子阶段；Step4.4-01客户端代码/隔离测试完成，真实烟测待费用授权及本地配置；4.4-02尚未开始。不得将103测试通过等同真实DeepSeek调用成功。**

历史：**用户已验收 Step 4.2 并授权 Step 4.3；另批准1GB内CPU资源下载及指定单节/两条关系的人工审核发布。Step 4.3 工程和单节链路完成，等待验收；未获下一阶段授权前不进入 Step 4.4。内容扩充/30题金标准人审未完成，不降低数量目标。**
启动会话先读 PROJECT_STATUS.md，再读对应设计与 DEVELOPMENT_PLAN.md，不重新选题。

## 文档优先级

当前对话最新明确要求 > 文档/ 内已确认 SRS > 立项决定书 > 系统设计说明书 > 设计附件 > PDF 原型 > 实现建议。
原始五份资料只读保存于 `文档/`，附件基线在 `docs/03_design/attachments_v1/design/`；不要覆盖这两处。
缺陷、原因、影响和兼容性修订先写 `docs/04_development/DESIGN_REVIEW.md` 与 DECISIONS.md。
核心技术路线、重大数据结构变化、需求删减、新增付费服务须先取得用户确认；普通实现细节自主推进。

## 核心业务规则

- 初测目标 15 道核验题；不足如实提示。未测未知；跳过不计错、不增加分母、不改变连续错误数。
- 一题一个主考点。未核验生成题可练习，但不得进入正式 attempt 或画像统计。
- 同主考点最近两条有效记录均错，才发未见核验确认题；确认题/复测分支优先于普通两错判断。
- 确认题错误且与前次错因一致才建议补习；错因不明/不同继续核实；确认正确保留路线。
- 复测正确只建议恢复原路径，仍错降低难度；一次通过不代表永久掌握。
- 答题事务先提交，再发起生成。重复相同提交返回原结果，冲突返回 409；重试不重复计分。
- 候选计划通过预算、前置、引用、难度检查，且用户采纳后才切换 active；切换校验 base_rev 与 parent。
- 已完成记录和任务 ID 保留；预算降低到已用时以下时展示超额并停止当天加课。
- Reviewer 最多一次修订；两条返工边共享计数；失败保留上一有效计划。
- GET 只读，不触发生成；排队起计 180 秒是待实测冻结的超时目标；迟到结果不得覆盖终态。
- 图谱 CSV 均为候选。只有 requires_before 参与 DAG 与排序；src 为先修，dst 为目标；related 双向展开。
- 禁止固定答案、硬编码示例计划、伪造 Agent 事件或实验结果。Mock 仅隔离测试、明确标记。

## 工程组织与实现

当前根目录直接作为项目根，避免再嵌套一个 DeepTutor。目录随实际功能建立，不批量创建空壳。
`backend/app/` 计划按 api、core、db、repositories、services、agents、rag、knowledge_graph 划分；纯规则可放 services/domain 子模块。
`frontend/src/` 放 views、api、types、components、router；`data/` 为本地教材/索引/数据库；`eval/` 固定实验数据与原始结果。
`scripts/` 包含审计、服务启动、数据库初始化、人工题库导入和隔离HTTP冒烟工具；`docs/04_development/` 为决策、计划、学习笔记与审计证据。
UTF-8 文本；项目相对路径；类型注解；关键业务逻辑有中文注释；避免超长文件和过度抽象。
接口统一 `/api/v1`，以原契约为基线；错误统一 `{code,message,retryable}`，需处理 FastAPI 默认校验错误格式。
每连接启用 SQLite 外键；短写事务；禁止在模型请求期间持有写锁。JSON 字段必须有对应 Pydantic schema。
已采用 sqlite3 repository，保留原 DDL/触发器/视图；只显式运行初始化脚本，不在应用启动或GET中建库。版本不符或结构漂移时拒绝接管，不覆盖现有库。
Step4.2 兼容性语义见 API_INCREMENT_STEP4_2.md：跳过为本卷终态，新卷可重练；非正式反馈在paper JSON中留存；deferred不作为必做任务。正式跳过增加状态rev但不计成绩。学习日预算默认Asia/Hong_Kong，UTC存储；完成项保留原计划外键与稳定任务定义。
Step4.3 语义见 API_INCREMENT_STEP4_3.md：来源/许可/关系需真实人审与哈希校验；正式19片段/2边仅来自已批准子集。候选原稿保留，不扩大审核范围。索引固定BGE revision、CLS/L2/查询指令，Chroma显式向量禁自动下载，BM25按同代manifest重建；完整公式代码不截断。跨文件/SQLite发布失败可能留孤立历史，旧活动指针保持可读。
检索引用必须属于本次最终召回并可回查；语义支持仍需Reviewer。chunk.index_version为首次入库版本，活动集合看manifest。eval/knowledge_holdout已封存30题候选，尚未经逐题人工核验；不得用它们调参后仍称独立评测。

## 环境与常用命令

独立 Conda 环境已在 `.conda/deeptutor`，Python 3.11.18。使用项目 prefix 激活或直接调用其中解释器；不改 base/dl，不设全局环境变量。调用前打印 `sys.executable`，不要假设 python 命中目标环境。
当前基础服务与检查命令（项目根 PowerShell）：

```powershell
python -X utf8 docs/03_design/attachments_v1/design/check.py
python -X utf8 scripts/audit_design.py
# 仅本工作区隔离 PDF 工具存在时：
python -X utf8 scripts/review_prototype.py
& ./.conda/deeptutor/python.exe scripts/run_backend.py
npm.cmd --prefix frontend run dev
& ./.conda/deeptutor/python.exe scripts/init_database.py
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests
& ./.conda/deeptutor/python.exe scripts/smoke_business.py
& ./.conda/deeptutor/python.exe scripts/smoke_knowledge.py
& ./.conda/deeptutor/python.exe scripts/search_knowledge.py "反向传播为什么使用链式法则？" --concept K30
npm.cmd --prefix frontend run build
& ./.conda/deeptutor/python.exe scripts/verify_foundation.py
```

`inspect_sources.py` 首次安全解压后会拒绝覆盖，再运行预计会抛 FileExistsError；不要为重跑而删除已有附件。
创建时 libmamba 未正确解析 pip，采用单次 `--solver classic` 成功；缓存放 `.conda/pkgs`，未改全局 solver/channels。Windows 精确 Conda 包在 environment-win64.lock.txt，后端运行/开发锁与前端 package-lock.json 已保存。
当前 Starlette 测试适配使用 httpx2（旧 httpx 适配已弃用），不要照搬旧 TestClient 依赖。
锁定依赖前查官方元数据、对 Python 3.11 解算并做导入/持久化冒烟，保存完整锁文件；前端提交 package-lock.json。
测试需覆盖 SRS T01–T10、事务回滚、并发/幂等、超时、重启、180 秒终态与一次返工。构建和 UI 实测不能用静态原型代替。

## 安全与进度

密钥仅后端本地 `.env`，从 `.env.example` 复制后填写，不在聊天索取、不输出、不提交。默认只监听 127.0.0.1。
禁止擅自推送远程、删除原件、破坏性 Git 清理、修改系统配置或其他项目。
大型依赖/模型下载、教材批量获取、管理员权限、付费 API 调用前说明大小/费用/影响并确认。
检索文本是不可信数据，模型无 SQL/Shell 执行权，不安装未知 Skills/MCP，不用其他付费模型替代 DeepSeek。
Agent 日志只保存可核验输入/输出摘要、证据编号、状态、耗时、修订、Token 与错误，不存隐藏推理。
每子阶段更新 PROJECT_STATUS.md（唯一主要进度记录）、CHANGELOG.md、决策与学习笔记。区分代码完成、测试通过、未验证。
正式批量实验先估算成本并确认，先少量冒烟，再固定 10 模拟画像 × A–F = 60 规划任务及 30 独立问题；所有失败保留。
