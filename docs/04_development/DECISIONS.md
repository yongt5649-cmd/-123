# 开发决策记录

日期2026-12-26。区分已确定与待验证，不能把建议当作用户批准的重大变更。

| 编号 | 状态 | 决策、原因与取舍 |
|---|---|---|
| ADR001 | 已确定 | 当前工作区直接作根目录，原件保留文档/；避免移动原件或多套嵌套工程；不复制一套新的原始文档 |
| ADR002 | 已确定 | 本轮只做4.0，用户确认后才4.1；本轮不建业务服务/环境、不下载模型、不付费调用 |
| ADR003 | 已确定 | SRS高于设计附件与原型；15表12路径原基线保留，问题通过审查和后续兼容性增量处理 |
| ADR004 | 已确定 | 确定性判分、幂等、时间预算、版本CAS由Python服务负责；模型仅提结构化建议，无写库或系统命令权 |
| ADR005 | 已确定 | 先保存答题再调用生成；采纳需独立短事务、base_rev/parent校验；失败/拒绝保有效版与已完成记录 |
| ADR006 | 已确定 | 仅先修边做DAG；57边仍为候选，结构检查不取代人工教学审核；related双向用于浏览 |
| ADR007 | 已确定 | 原check.py保留，PowerShell以-X utf8运行；新增自有脚本显式UTF-8；隔离PDF阅读工具不进入业务环境 |
| ADR008 | 推荐，4.1验证 | Python3.11独立Conda；先基础Web依赖分层锁定；最新NetworkX3.7不适配，选3.4.2候选。不为追最新升级核心Python路线 |
| ADR009 | 推荐，4.2落地 | 先sqlite3 repository保留原SQL；不强制ORM。JSON字段用Pydantic与schema_version约束，比全表重构成本低 |
| ADR010 | 推荐，4.3验证 | bge-small-zh-v1.5 CPU起步，8GB显卡可选；无必要引入大型生成模型本地部署。模型下载前确认大小 |
| ADR011 | 推荐，4.3落地 | 来源、审核与索引manifest先使用版本化sidecar；保持原表；如需关系审核数据库旁表则作为增量迁移另审 |
| ADR012 | 已确定 | 五角色LangGraph图，共用一次revision；等待补测即终止本run；普通GET不重新生成；重启中断不静默付费恢复 |
| ADR013 | 待冻结 | 跳过是否可在原卷补答：建议终态跳过、重练新卷；原卷恢复需求会影响不可变attempt，需要4.2前确认 |
| ADR014 | 待冻结 | 未核验练习保存在paper JSON+receipt候选方案；若要可查询追加流水再议迁移，正式attempt禁止绕过触发器 |
| ADR015 | 待冻结 | deferred可承载延后拓展，但选学与延期的UI区别需明确；新增optional_tasks字段先记录契约增量 |
| ADR016 | 已确定 | 仓库Markdown交付接管记录；README仅写真实可执行的审计命令，业务启动命令待实际验证；状态独立集中维护 |

尚未有核心技术路线改动、数据结构重大修改、付费服务新增、授权延期或需求删减。

## Step4.1 决策补充（2026-12-26）

- ADR002阶段授权已更新：用户明确允许4.1，完成后等待验收，不自动4.2。
- ADR008已落地：prefix`.conda/deeptutor`避免写全局环境目录；Python3.11.18，classic仅对本次命令使用，原7环境指纹不变。
- ADR017：最小FastAPI/Pydantic/Uvicorn+Vue/ElementPlus/Axios/Router先验证；不提前装Embedding/Chroma/LangGraph。当前Starlette使用httpx2测试适配，取代已弃用的旧httpx分支。
- ADR018：健康只检API存活、实时UTC/uptime，不初始化业务库或验证模型；业务就绪信息保持未初始化/未启用，避免误导。
- ADR019：根.env由Pydantic读取；Vite只取服务地址配置，不把根.env或Key注入bundle。开发代理和明确origin的CORS并存。
- ADR020：真实HTTP验证作为本轮可执行通信证据；浏览器工具宿主不可用，UI交互和截图留待验收，不能声称已做E2E。
- ADR021：Git初始化后因账户归属触发沙箱刷新异常，保留本轮空仓库备份并由用户上下文恢复；不改全局safe.directory或系统权限。

## Step4.2 决策补充（2026-12-26）

以下为用户授权的基础业务实现细节，未更改核心架构，不表示用户已单独审批每条选择。4.1已由用户验收，当前4.2完成待验收。

- ADR009已落地：标准库sqlite3 repository，沿用原15表/视图/触发器。显式初始化导入42概念；不导入未经审核候选边。user_version=1与application_id标记项目库，已有未知库或结构漂移拒绝接管；无破坏性迁移。
- ADR013实现冻结：本卷跳过为终态，可重复相同NULL提交，改答409；重练新卷。正式跳过保留流水并增rev，统计及连续有效错误忽略NULL，不伪造错题。
- ADR014实现冻结：paper.items为版本化快照+responses。非正式反馈与receipt持久化，但不进入attempt/画像；换请求键仍由本卷响应记录去重。原formal触发器保留。
- ADR015实现冻结：days中为本轮必做，deferred为延后项，不能完成或消耗本轮必做预算；不新增optional字段。4.5需明确展示文案，选学需求仍保留。
- ADR022：receipt摘要覆盖method/path/规范化body；请求键跨路由全局唯一，同键不同请求409；响应状态/body与业务变更同事务提交。业务唯一性独立于请求键，防换键重复计分。
- ADR023：每次连接外键开启，读mode=ro，写mode=rw+BEGIN IMMEDIATE；正式成绩、profile.rev、试卷反馈及receipt同一短事务。生成后续另行执行，不能回滚已保存成绩。
- ADR024：采纳candidate要求关联run可用、base_rev及parent仍匹配；唯一active与CAS同时保留。保存候选为内部接口，不开放任意计划/伪造run的公开路由；完整引用/难度Reviewer在4.4补齐。
- ADR025：完成时间UTC存储，预算按LEARNING_TIMEZONE学习日（默认Asia/Hong_Kong）计算实际已用分钟；稳定task_id不得重定义，保留progress原plan_id。降低预算不删除旧记录，超额后拒绝继续当天加课。
- ADR026：题库导入必须显式--allow-verified确认真实人工审核，并附reviewer/reviewed_at/source/note；相同ID不同内容拒绝，用新ID表达新版。审核字段和命令确认仅记录声明，软件不能自动证明审核真实性。
- ADR027：无正式题目时真实返回不足，不使用自动生成题或测试夹具补齐15题。测试合成题与手工候选仅临时库；真实HTTP冒烟也只在隔离库运行未核验练习，不生成生产Agent事件。

上述选择与公开API/内部JSON结构详见API_INCREMENT_STEP4_2.md；T01–T10完整集成、检索/生成依赖仍未完成。

## Step4.3 决策补充（2026-12-26）

- 用户已验收4.2并授权4.3；另明确同意模型/依赖总下载1GB以内、项目内CPU验证。本次实际wheel207579268字节、模型96405251字节，不改旧Conda环境、无CUDA/付费模型。
- ADR010已验证CPU路径：BAAI官方bge-small-zh-v1.5固定revision，Torch2.9.1+cpu/Transformers4.57.3，CLS+L2归一化，显式本地safetensors加载；不引入其他Embedding提供商。
- ADR011/D10落地：版本化来源/关系审核旁文件；原57边保留pending，只发布有真实审核记录的子集。NetworkX3.4.2仅检查requires_before，related浏览双向。审核档案与正式edge短事务更新分开处理孤立审计文件，不扩表。
- ADR028：分块完整保留Markdown代码/公式，400字符/约60字符完整小段重叠；超模型token限制显式拒绝，不截断。原始文件只读，保留版本/行号。单节下载不扩为整站教材抓取，图片未下载。
- ADR029：Chroma1.5.9 PersistentClient明确传Embedding向量、禁默认Embedding与匿名遥测；BM25从同代manifest确定性重建，不保存pickle。中文单字/双字+英文数字词冻结，BM25参数及RRF10/10/60/5沿原设计。
- ADR030：独立版本+文件发布锁，先向量验证、后SQLite提交、最后原子active指针。chunk.index_version保留首次入库值，活动ID以manifest为准；不改15表来存多代关联。最后文件切换失败保旧指针但可能保留孤立原文/rev变动，明确记录该跨存储边界。
- ADR031：来源/许可/标签纳入不可变片段标识；重新标注创建新ID，不覆写旧片段；旧召回上下文可继续回查。图谱或索引发布增加profile.rev，使旧候选快照过期但不删除active。
- ADR032：只新增原契约GET graph/chunks，检索/发布为内部服务及CLI，避免无授权上传/任意计划入口；普通GET不加载模型或发网络请求。
- ADR033：检索结果必须使用本次最终召回集合校验引用，ID存在不足以发布结论；语义支持仍由4.4 Reviewer判断。隔离真实BGE冒烟的SYNTHETIC审核字段不是人工审核，不写生产库。

无核心架构、原DDL、API基线或验收数量删改。正式来源/边是否获人工核验，以及30题评测准备情况，以PROJECT_STATUS与审核记录为准。

## Step4.4-01

优先执行下一未完成子阶段客户端，不跳过真实烟测验收直接搭建全部编排。使用已安装HTTPX；官方端点白名单、不跟随重定向、显式付费授权、不自动重试；禁用思考模式且丢弃reasoning_content。服务端usage单独提取，失败用量未知不伪造为0。真实烟测在费用授权后单次执行；不把网络失败标成可证明未计费。

## Step4.4-02

使用LangGraph1.3.6真实StateGraph；端口需显式注入，无默认模型结果。控制流可在隔离端口验证；真实烟测费用依赖保留。返工计数由图控制，不能由模型覆盖。云追踪关闭，事件只按实际节点执行生成，不写伪造生产事件。

## Step4.4-03

复用既有validate_plan，不平行重写预算/先修逻辑；程序否决不能被模型accept覆盖。逐结论语义判定必须覆盖全部序号，unknown不默认通过。Tutor召回固定并供Reviewer回查，禁止评审时换检索集合。无写库权限，发布仍需4.4-04事务。

## Step4.4-04

- ADR034：不改原15表DDL，通过兼容扩展 `RunContext`（可选默认值字段保存 `concept`/`parent_plan_id`/`feedback_action`/`evidence_ids`/`deadline`/`result_id`/`lesson_id`/`error_code`）保持既有 `PlanService._fresh` 与历史测试零破坏。
- ADR035：单进程 FastAPI `lifespan` 启动时仅对已初始化受管库执行 `recover_interrupted()`，将遗留 `queued`/`running` 标为 `interrupted`，绝不自动建库或静默付费重跑；生产默认执行工厂严格 `allow_paid=False`。
- ADR036：入队即持久化 `deadline`（默认 `started + 180s`），`GET /runs/{id}` 与 `GET /lessons/{id}` 严格只读（`mode=ro`）；最终发布采用单事务 `BEGIN IMMEDIATE` + `SAVEPOINT publish_sp`，复核 `state='running'`、截止时间、`base_rev`、`parent_plan_id`、`validate_plan` 与最终召回引文完整性，仅写 `candidate`（不直接切 `active`），迟到结果与校验失败均不污染既有状态。
