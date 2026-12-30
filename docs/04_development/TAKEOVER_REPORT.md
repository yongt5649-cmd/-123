# DeepTutor 项目接管报告

日期：2026-12-26（Asia/Hong_Kong）。阶段：Step4.0已完成，按本轮要求暂停，等待确认进入Step4.1。

## 接管结论

已找到全部五份指定资料，完成三份DOCX内容/表格/嵌图阅读、10页PDF逐页视觉检查及设计附件安全解压和审计。现有方案主线一致，可以继续按已确认路线开发。
当前工作区只有设计资料，没有后端、前端或正式课程数据。附件结构检查通过，仍有必须在实现时补齐的服务约束；**不能据此宣布系统可运行或T01–T10通过**。
本轮没有修改原设计、创建Conda业务环境、生成业务代码、下载Embedding、调用付费API或推送远程。

## 实际发现的资料与初始目录

初始递归扫描只有`文档/`及以下五文件，无AGENTS、源码、Git仓库或其他废弃项目资料：

| 原始文件 | 大小bytes | 阅读与识别结果 |
|---|---:|---|
| DeepTutor_项目立项决定书_V1.0.docx | 42,944 | XH-202630，六天、七章、单人开发，明确产品规则、五角色和六组实验 |
| DeepTutor_需求规格说明书_SRS_V1.0.docx | 229,573 | FR01–FR10、UC01–UC05、T01–T10、教学判定、性能目标与评测口径；含1幅用例图 |
| DeepTutor_系统概要与详细设计说明书_V1.0.docx | 283,405 | 状态/协作、判分/计划、事务、检索、接口、故障恢复；含架构与状态图2幅 |
| DeepTutor_学习网站交互原型_V1.0.pdf | 607,804 | 10页固定示例，1160×760，76个内部跳转；四入口与确认/复测/协作流程 |
| DeepTutor_系统设计附件_V1.0.zip | 6,657 | design/schema.sql、openapi.json、concepts.csv、edges.csv、check.py、README.md |

ZIP先检查路径、链接类型、展开大小和目标冲突，再写入`docs/03_design/attachments_v1/design/`；未覆盖既有文件。
原件SHA-256见[evidence/source_manifest.json](evidence/source_manifest.json)，最终复核全部一致。DOCX正文、标题、表格单元格、公式文本、页眉页脚已从OOXML提取，三幅嵌图已查看；本轮未修改DOCX，也未做整本文档在Word中的排版验收。

## 项目理解与核心业务

系统服务学习深度学习的学生，用核验题建立带证据量的画像，结合领域资料与先修关系生成可解释的学习建议。重点是领域知识、个性化生成、多智能体协同，而不是简单聊天或静态课程网站。
首期单机单学习档案，七章固定，可自主跨章学习；首页、诊断、计划与图谱、讲义与练习四入口。登录、错题本、自由问答、导出、Docker属于P1。

确定性程序承担判分/计数、幂等、DAG、预算和事务；LangGraph负责五角色条件路由，DeepSeek提供结构化解释/生成；RAG提供可回查证据。普通浏览只读保存结果。
贯穿案例需要真正经历：K30目标/60分钟预算→K06有效两错→未见确认题→同错因才补习→70分钟初稿评审发现超10→最多一次修订→用户采纳才切换→复测成功/失败/拒绝三分支。具体计划由规则和任务数据产生，不能按案例固定返回。
答题与模型调用分开提交；用户可拒绝，旧有效版和已完成记录始终保留。单次复测结果不能包装为长期掌握。

## 环境结果与可运行建议

| 项目 | 实测结果 | 对后续影响 |
|---|---|---|
| 系统/CPU | Windows11专业工作站版26300，i7-14650HX，16核24线程 | 原生PowerShell开发可行 |
| 内存/显卡 | 31.78GiB内存，RTX4060 Laptop8188MiB，驱动621.40 | 轻量中文Embedding可用CPU起步；8GBGPU可选，未验证新环境CUDA |
| 存储 | 工作盘约393.97GiB空余 | 足够小规模课程/索引；模型缓存应避开空间较少的系统盘 |
| 工具 | Git2.55.0.windows.3，Node24.18.1，npm11.16.0，Conda25.11.1 | 工具存在，仍需依赖解算/真实启动与构建 |
| Python | 默认3.14.6；base3.13.9；dl3.10.22；无deeptutor | 后续新建独立3.11环境，不污染现有环境 |
| Docker/WSL | Docker CLI29.6.2但引擎未连接；WSL状态访问拒绝 | 容器P1不阻碍P0；不擅自启动服务/改系统 |
| 网络/权限 | 沙箱CIM/网络受限；提升只读查询成功；代理TLS失败，单进程直连官方PyPI成功 | Conda/npm/HuggingFace分别小规模探测；不承诺所有下载可用 |

详见[ENVIRONMENT.md](ENVIRONMENT.md)。为检查PDF，仅从官方PyPI安装PyMuPDF1.26.7到本工作区`.tools/pdf_review/`，wheel18,405,952bytes，未写现有Python/Conda环境。没有安装业务大型依赖。

## 设计与数据库/API一致性

实际DDL对象：15表，mastery视图1个；formal/immutable触发器2个；by_question/single_active显式索引2个。外键检查无错误。
API实际12路径12操作，OpenAPI3.1，统一servers=/api/v1；POST均有必需Idempotency-Key，请求/响应JSON、统一错误code/message/retryable与系统设计一致。路径与各表映射见[DESIGN_REVIEW.md](DESIGN_REVIEW.md)。

已执行的检查：

```text
python -X utf8 docs/03_design/attachments_v1/design/check.py
OK 42 concepts 57 edges 12 paths
python -X utf8 scripts/audit_design.py
source_hashes_unchanged: true
all_probe_expectations_matched: true
foreign_key_check: []
```

本轮审计解释器为默认Python3.14.6/SQLite3.50.4，不等于Python3.11运行基线。原check.py在默认WindowsGBK下读取JSON失败；使用-X utf8通过，未改原脚本。
新增15个内存数据库探针验证约束和已知缺口。外键、零预算、重复边、自环、关系类型、未核验正式答题、重复答题、UPDATE不可变、单active、修订上限均受约束；**先修环、非试卷成员作答、DELETE成绩、非法JSON、任意run.state可被DDL接受**。后者必须在服务事务/JSON模型/状态机处理，不能当成全部业务安全已满足。

无核心路线互斥冲突，主要缺口为实现细节尚未冻结：

- 未核验练习不能写attempt，但反馈留存路径需明确；建议paper版本化JSON+receipt，不绕过触发器。
- 跳过占用试卷/题目唯一键，不能原地改答；建议本卷跳过为终态，重练开新卷，4.2前确认。
- 单active索引不能替代采纳时parent/base_rev检查；必须事务内CAS，过期409。
- JSON字段内部Schema、幂等摘要/响应状态、事件Token与错误映射、终态转移、活动索引清单需补齐。
- 关系没有审核与来源字段；先建版本化审核清单，57条仍为候选；重大迁移另行确认。
- /graph无学习状态，可与/home.stats合成；当前API没有独立选学任务字段，需要明确deferred显示语义。

详细D01–D15已记录原因、影响、建议、阶段和决策状态，本轮未覆盖原DDL/API。

## 知识图谱与原型检查

42节点，章节分布7/6/6/6/6/6/5；57边=49 requires_before+4 related+4 applied_to。没有重复节点/边、无效端点、自环或全图孤立节点。只对49先修边排序/查环，标准库与现有NetworkX3.4.2交叉验证均为DAG。
K30递归先修为K03/K04/K05/K06/K07/K29。关系方向与文档示例一致，但教学必要性与引用出处仍需逐条人工核验。没有已核验正式图谱发布版本。

PDF10页均已用PyMuPDF渲染查看，全文/76链接与图像存`evidence/prototype/`。所有跳转目标有效；第2页A错误到第3页补习建议、B正确到第6页；第5页A到第6页通过、B到第7页未通过；第3页保留路径跳图谱，图谱可到第10页自主学习。
视觉采用深蓝导航、黄色主按钮/状态强调、浅底双栏卡片。未见内容裁切或重叠，第3页句号单独换行，侧栏长句在2/5/10页折行，应在真实网页修整。原型未提供真实档案输入、持久化、空库和失败流程；这些应按SRS补齐。
原型尺寸不等于真实浏览器布局通过，1366×768/1920×1080及交互必须等4.5实际页面完成后测试。

## 推荐版本与兼容性结论

已查官方文档与PyPI元数据，推荐Python3.11、FastAPI0.168.5、Pydantic2.14.4、Uvicorn0.58.0、LangGraph1.3.6、langchain-core1.9.6、ChromaDB1.5.9、NetworkX3.4.2、pytest9.2.0作为解算候选。
上述FastAPI/LangGraph/core/Chroma直接声明对Pydantic有交集，仍未验证传递依赖/Windows wheel/实际导入，不写成兼容保证。最新NetworkX3.7要求Python>=3.12，故不直接用最新。
前端Vue3/ElementPlus2/Router4、Vite8候选，当前Node24满足Vite版本门槛；精确patch与TS/Axios/ECharts/Markdown/KaTeX在4.1/4.5官方查询后锁定。
建议CPU模式bge-small-zh-v1.5，下载前核对模型revision/许可/实际大小并确认。完整来源、约束和官方链接见[DEPENDENCIES.md](DEPENDENCIES.md)及保存的PyPI JSON。

## 缺少资源与风险

| 资源 | 当前可确认数量/状态 | 下一步 |
|---|---|---|
| 课程教材 | 0套已入库并完成许可核验的教材 | 准备3–5套目标资料的许可/版本/定位清单，优先一章，不批量抓盗版 |
| 知识点/关系 | 42点57候选边；已附逐边审核证据0条 | 不能把候选自动标人工核验；补来源和审核记录 |
| 正式题库 | 0道可导入的人工核验题 | PDF自编例题未附正式题库核验记录；目标80题，人工逐题核对 |
| 独立评测 | 0份30题评测数据；0组固定模拟画像 | 准备30题参考答案/出处、10画像5对单变量，防开发集泄漏 |
| 模型/凭据 | 未下载Embedding；未配置/测试DeepSeek | 本地填写.env模板，后续小样本前确认费用；不在聊天索取Key |
| 工期 | 总6天，前2天文档已确认，开发交付剩余时间需明确 | 完整规模高风险，先贯穿案例，任何数量/组别不足如实列出 |
| 测试/工程 | 无业务实现、锁文件、正式实验或浏览器E2E | 不承诺时延/准确率/成本；逐阶段真实运行后记录 |

当前无需用户立即提供密钥或批准业务迁移。进入4.1只需阶段确认；跳过语义/练习记录/选学字段到4.2前冻结，大模型与下载费用到对应阶段审批。

## 六天计划与下一阶段

详细可跟踪任务、每项依赖/优先级/验收及T01–T10映射见[DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)。原总周期下：第3天工程+基础业务+一章检索，第4天Agent+四入口联调，第5天验收/实验，第6天封版复现。若材料/人工核验/网络/成本批准不及时，全规模目标难以可靠完成；不擅自减少要求或伪造完成数量。
Step4.1具体执行为：独立3.11环境→最小Web依赖官方解算锁定→FastAPI健康接口→Vue真实请求/加载失败重试→测试与前端构建/本地页面检查→写可复现启动命令及状态更新。暂不一次性安装模型全栈。

## 已创建的交付文件

根目录：AGENTS.md、PROJECT_STATUS.md、CHANGELOG.md、README.md、.gitignore、.env.example。
开发记录：本报告、DESIGN_REVIEW.md、DEVELOPMENT_PLAN.md、DECISIONS.md、LEARNING_NOTES.md、ENVIRONMENT.md、DEPENDENCIES.md。
审计工具：scripts/inspect_sources.py、audit_design.py、review_prototype.py。
证据：source_manifest.json、三份DOCX文本/嵌图、PDF10页图/全文/链接、design_audit.json、pypi_metadata.json，以及最终保存的审计输出。
原件与解压基线未变。根README给出实际目录；没有创建无作用的业务空目录。

本轮仅完成Step4.0。下一步等待用户确认进入Step4.1。
