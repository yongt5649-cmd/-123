# 设计一致性审查

审查日期：2026-12-26。基线为原始三份 DOCX、原型与解压附件；优先级见根 AGENTS.md。
本轮仅审计与建议，未修改 schema.sql、openapi.json 或 CSV。证据在 `evidence/design_audit.json`。

## 一致的设计

立项、SRS 和系统设计均指向单机单档案、七章课程、四个入口、五个 Agent、DeepSeek、混合检索和用户采纳后切换计划。
数据库实际为 15 表、1 视图、2 触发器及 2 个显式索引；API 为 OpenAPI 3.1、servers=/api/v1、12 路径/12 操作。全部 POST 声明必需 Idempotency-Key。
CSV 实际 42 节点、57 候选关系，方向 src 先于 dst 与设计一致。49 先修边无环，4 相关、4 应用均不参与 DAG。
关键闭包 K30={K03 导数、K04 偏导数、K05 复合函数、K06 链式法则、K07 梯度、K29 计算图}。这仅验证拓扑，不能证明教学关系已经人工核验。

## 问题、影响及兼容性建议

| ID / 优先级 | 原文或实测证据 | 影响 | 建议、阶段与决策状态 |
|---|---|---|---|
| D01 / P0 | check.py 用 read_text() 读取中文 JSON；默认 Python 报 GBK UnicodeDecodeError | Windows 自检不可直接复现 | 当前用 `python -X utf8`；未来自有脚本显式 UTF-8，不改附件基线。已采用 |
| D02 / P0 | question.payload、paper.items、run.snapshot、event.detail、plan.body、lesson.body 均为 TEXT | 非法 JSON 可以进库，题目/计划内部字段契约不明确 | 4.2 定义 Pydantic JSON 模型、稳定 schema_version 和 repository 校验；paper.items 保存完整题目版本快照，不能只存可变题号。不必重建表 |
| D03 / P0 | DDL 允许向 paper.items=[] 的试卷提交 q；正式 attempt 仅按 paper_id/qid 唯一 | 试卷成员、选项、主考点、快照及核验资格不是外键能够验证的 | 服务事务先校验成员/选项/类型再写；答案按快照评分，标准答案只在提交后返回；测试伪造成员与变更题号 |
| D04 / P0 | formal 触发器阻止未核验题进入 attempt；FR07 允许此类题练习 | 未核验反馈与历史没有独立表，不能为了留存绕过正式保护 | 4.2 建议在 paper.items 的版本化 JSON 保留非正式反馈，并用 receipt 去重；若要求独立查询/长期追加流水，再提小型迁移供用户确认。当前待冻结细节 |
| D05 / P0 | immutable 阻止 UPDATE attempt，未禁止 DELETE；plan.body/progress 无追加只读保护 | 历史保护依赖服务层，不能声称数据库全面不可变 | repository 禁止删除正式成绩/已完成项、题目修改出新 ID；必要时后续追加保护触发器，先记录迁移而非改原件 |
| D06 / P0 | 跳过可写 choice=NULL/correct=NULL，但占用 paper_id/qid 唯一键且 UPDATE 被禁 | 同一份卷跳过后改答会与不可变流水冲突 | 建议本次跳过为终态，重练开新卷，不增加错误/分母；若要求原卷可恢复作答，需设计跳过事件与正式答卷分离。4.2 前确认语义 |
| D07 / P0 | run 有 base_rev，plan 有 parent/run_id；OpenAPI 不暴露画像 rev、计划 base_rev | 单 active 索引仅防两个 active，不能防旧画像/旧父版本被采纳 | 从 plan.run_id 回查 base_rev，在 `BEGIN IMMEDIATE` 内比较 profile.rev/current parent 后归档/激活/递增；过期 409；首页不必新增 rev 才能由服务器完成 CAS |
| D08 / P0 | receipt 仅 request_key/digest/response；run.request_key 另有唯一约束 | 相同键跨路由、冲突内容及失败重试语义未定 | digest 覆盖 method+path+规范化 JSON；定义键作用域和请求生命周期，原响应含 HTTP status；与业务写同事务；不同内容 409，POST /runs 去重同样比对快照摘要 |
| D09 / P0 | plan.body/API 只有 days/deferred；示例要求选学拓展；progress.task_id 指向 JSON 任务 | 选学/延期语义和完成项跨版本计时不明确 | 必做任务只进入 days，拓展可用 deferred + 明确展示文案作兼容起点；若需要独立 optional_tasks/任务类型则在 4.2 形成契约增量，不擅自扩 API。完成时验证任务属于可完成版本，保留原 task_id/日期/时长 |
| D10 / P0 | CSV/edge 没有核验状态与来源；/graph 节点只含 chunks，无 mastery 字段 | 无法把候选关系直接当正式约束；图谱状态缺少独立字段 | 4.3 先维护带 src/dst/kind、来源定位、审核人/时间/状态的版本化旁表文件，正式发布仅取核验集；前端将 /graph 与 /home.stats 按 concept 关联。必要迁移另行确认 |
| D11 / P0 | event 只有 agent/status/detail/ms；API events 为 reason/refs/ms/revision | 新要求 Token、输入/输出摘要、error_message 尚无明确映射 | detail 版本化 JSON 保存 input_summary/output_summary/evidence_ids/revision_count/token_usage/error_message；ms→duration_ms，run_id 外键关联。API reason 为可公开决策摘要，不存隐藏推理；评测可直接导出 detail |
| D12 / P0 | run.state 为任意 TEXT，revision 只限制 0/1；资料不足/超时状态靠应用解释 | 无法靠 DDL 保证终态不可逆、共用返工上限、重启恢复 | 4.4 定义枚举/允许转移表，队列开始即持久化截止时刻；写结果时比较 run 当前状态与 revision；迟到结果丢弃；重启标中断不自动重新付费 |
| D13 / P0 | chunk 有 index_version；没有活动索引指针、模型参数、来源 URL/哈希字段 | 仅 Chroma 持久化不足以恢复一致的 BM25/原文引用 | 4.3 加本地版本清单/原子切换指针，保留 SQLite 历史 chunk；sidecar 来源清单含 URL、许可、版本、定位、内容哈希、模型 revision/维度/分词。若数据库结构扩展属重大变化先确认 |
| D14 / P1 | /runs.state、answer.next、plan.status、edge.kind 有些为无枚举字符串；default 错误未逐码定义 | TS 分支与服务字段容易偏离；FastAPI 默认 422 格式不匹配 | 4.1–4.2 生成类型并冻结业务枚举，异常处理统一 code/message/retryable，契约差异以增量文件记录；不为了新增健康接口覆盖原12路径 |
| D15 / P0 | PDF 固定演示数据；第 3 页句号单独换行，第 2/5/10 页侧栏长句折行；原型宽1160高760 | 直接套原型会遗漏真实输入、空库、采纳动作、公式与响应式状态 | 4.5 保留暖黄/深蓝/浅底和双栏卡片风格；增加真实表单、明确采纳/拒绝、引用定位、失败/重试；在1366×768和1920×1080实际检查。原型只作为视觉依据 |

## 数据库—接口映射

| 接口（均 /api/v1） | 主要存储 | 必须在实现中补充的约束 |
|---|---|---|
| PUT /profile | profile.goal/days/minutes/rev | goal 存在、严格正整数、相同值不增 rev、修改后提示重排 |
| GET /home | profile、active plan、progress、mastery、attempt | last_cause 从最近有效 attempt 计算；未测 answered=0 显示未知，不假定掌握 |
| GET /graph | concept/edge、tag/chunk | 候选/正式发布隔离；节点状态联接 home，related 双向呈现 |
| POST /papers | question、paper、receipt | 抽未见核验题、题量不足 needs_input；保留题目快照，不泄漏答案 |
| POST /papers/{id}/answers | attempt/profile.rev/receipt；非正式反馈另存 | 判分原子提交、同答幂等、异答409；特殊卷先分流；不把跳过计错 |
| POST /runs | run.request_key/base_rev/snapshot | 202 后队列执行；校验触发卷归属及资格、请求摘要一致 |
| GET /runs/{id} | run、event.detail | 有序事件、终态、result_id；不重新运行模型 |
| GET /plans/{id} | plan.body/parent | current 可 null；proposal 可为待查看版本；非候选隐藏采纳 |
| POST /plans/{id}/decision | plan/run/profile/receipt | parent+base_rev CAS；拒绝只改候选；第一份 parent=null |
| PUT /tasks/{id}/completion | progress、plan.body、profile.rev | 验证任务存在与版本归属；重复不计时；已完成稳定编号 |
| GET /lessons/{id} | lesson.body、citation | sections.refs 只映射可回查 chunk，未核验练习明确标注 |
| GET /chunks/{id} | chunk | title/version/locator/body 一致，历史片段可查；许可/URL 由来源清单支撑 |

## 图谱教学审查待办

当前结构无错误，但 57 条关系均未附教学出处，不等于已核验。K30 的完整先修闭包比 PDF 节选更广，正式推荐应遵循核验后的闭包。
K25 过拟合、K26 损失函数等节点在先修子图中可作根节点，不能因为无先修入边就推断“不需要基础”。K12→K30 是 related；自动求导 API 熟练与数学链式法则掌握不能互相替代。
每一关系需核对“严格先修”与“有帮助的相关”；不能为凑数量添加关系，也不能自动删掉未经审查的关系改变原设计。

## 本轮执行边界

15 个探针全部符合探针预期，其中 DDL 接受环、非试卷成员作答、删除 attempt、非法 JSON、非法运行状态是已证实的服务层约束缺口。
这些是设计审计，不是 T01–T10 通过证据。尚未执行 API Schema 完整验证器、FastAPI 实现对比、并发事务、真实题库或重启测试。

## Step4.2 处理进展（2026-12-26）

上文“本轮”指4.0审计时点。4.1已由用户验收，4.2现已完成57项测试及真实隔离HTTP重启验证；原始schema/openapi/CSV仍未覆盖修改。详见API_INCREMENT_STEP4_2.md。

| 缺口 | 本阶段处理及剩余范围 |
|---|---|
| D02 | 已定义题目、试卷、run上下文、计划体的Pydantic JSON模型与版本；event/lesson完整模型在4.4实现，不声称所有未来JSON已覆盖 |
| D03 | 已验证试卷成员/选项、快照判分、审核资格、答案不泄漏与换键重复提交 |
| D04 | 采用paper JSON responses+receipt保存非正式反馈，不写正式attempt；重启可恢复，未新增流水表 |
| D05 | 服务不提供删除成绩/完成项或原ID改题入口；稳定任务定义校验。仍不宣称管理员直接SQL无法篡改/删除 |
| D06 | 实现本卷跳过终态、可新卷重练；NULL不计成绩，正式流水改变rev；不改immutable触发器 |
| D07 | 采纳事务内base_rev+parent CAS、唯一active与回执一起提交；并发/过期/回滚测试通过 |
| D08 | 全局请求键+method/path/body摘要，持久化status/body；同键异请求409。/runs生命周期到4.4实现 |
| D09 | days必做、deferred延期；稳定ID、原计划FK、实际完成日预算与已用分钟保留。完整UI区别在4.5 |
| D10/D13 | 正式edge不导入候选；来源审核/图谱发布/索引清单/检索留待4.3 |
| D11/D12 | 仅为基础计划持久化校验run上下文与可用状态；未伪造Agent事件，完整状态机/队列/日志到4.4 |
| D14 | 统一错误与已实现字段/分流枚举、原契约成功响应形状断言和增量文档完成；剩余5路径未实现，不是全量契约验证 |
| D15 | 4.2保持前端源代码，基础构建/通信回归通过；业务页面和浏览器布局测试在4.5 |

D04/D06/D09为兼容性实现细节，记录后在授权范围内落地，不声称用户已逐条单独批准。正式题库0，人工核验/许可缺口不能由本阶段合成测试替代。

## Step4.3 处理进展（2026-12-26）

D10：来源/关系审核旁文件与原edge事务发布已实现；用户真实批准一节及2边，其他55边不自动发布。NetworkX先修DAG、related双向、环拒绝保旧版、跨章浏览及递归先修/路径均测试。GET graph保持原字段，学习表现仍通过home关联，未增加假mastery。
D13：模型/原文/许可固定哈希、同代manifest、Chroma显式向量/BM25同ID、独立版本与原子活动指针已落地；历史片段不删除。chunk.index_version是首次入库版本，活动集合由旁文件定义，不为多代关联重构15表。跨文件与SQLite并非同一ACID事务；最后指针替换失败可能留孤立片段/rev变动，旧指针仍能读，已有测试证实。
D14：新增graph/chunks沿原成功响应契约，10运行路径；剩余runs/lesson到4.4。引用资格校验与语义支持分别处理，不能将ID校验通过写成答案已审核。
D11/D12完整Agent日志/状态机/截止时刻/返工仍未实现。D15业务UI/布局仍待4.5。本阶段85测试与真实模型/重启/HTTP证据不等于浏览器E2E或30题独立准确率。

## Step4.4-01协议落地

JSON模式可能返回空白，合法JSON也可能不符合业务Schema，二者独立检查；finish_reason非stop拒绝，截断不尝试补齐答案。只提供传输/结构层，业务预算/引用/难度与队列硬截止仍在4.4-02至04。无数据库迁移，无检索算法修改。

## Step4.4-02

D11/D12仅落实共享输入/状态与内存执行事件、共享revision控制；持久队列/截止/重启与迟到保护未完成。draft_ready不能直接映射生产run.ready，必须经过4.4-03全量约束和4.4-04事务。未改原DDL或API。

## Step4.4-03

D11/D12持久化仍待4.4-04；本轮仅完成评审框架。缺少明确难度数值模型时不擅自增加能力分数表，采用有原文/学习证据的语义适配判定，真实准确性待获授权实测；不以夹具宣称教学效果。

## Step4.4-04

D08：`/runs` 接入全表 `receipt`（202 幂等回执与跨路由/异内容 409）并与 `run.request_key` 同事务提交。
D11：`event.detail` 落地版本化 `StoredEventDetail`（含 `reason`/`refs`/`revision_count`/`input_summary`/`output_summary`/`evidence_ids`/`token_usage`/`error_code`/`error_message`，不存隐藏推理或原始异常），`GET /runs/{id}` 严格只读映射原契约七字段。
D12：落地不可逆终态状态机（`queued`/`running` → `ready`/`needs_input`/`failed`/`timeout`/`interrupted`）、入队起计 180 秒持久化截止时刻、事务外执行与迟到结果丢弃、重启中断零静默重试，以及 `SAVEPOINT` 原子发布候选计划与 `lesson`/`citation`；至此原契约 12 条路径全部运行，D15 前端业务页留待 4.5。
