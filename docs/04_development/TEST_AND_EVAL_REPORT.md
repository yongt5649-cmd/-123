# DeepTutor 测试与评测报告（V1.0 实测基线）

日期：2026-12-26（Asia/Hong_Kong）  
企业课题：XH-202630（上海云之脑智能科技有限公司）  
测试环境：Windows 11 x64（NT 10.0.26300）、项目独立环境 `.conda/deeptutor/python.exe`（`Python 3.11.18` / `SQLite 3.55.0`）、`Node v22.15.0` / `npm 10.9.2`、无头 Edge（`1366×768` & `1920×1080`）。  
**付费调用次数：`0`（本报告不包含任何未授权的真实 DeepSeek 付费批量结果；未运行的真实实验组全部如实标为 `NOT_RUN / 缺测`）。**

---

## 一、实测总览与图表

| 验证维度 | 实测结果 | 证据路径 | 真实边界说明 |
|---|---|---|---|
| 后端自动化与 SRS 验收测试 | **167 passed / 0 failed**（13.74 s） | `evidence/step4_7/pytest_results.xml` | 模型与语义评审为隔离夹具端口；非真实 LLM 语义准确率 |
| SRS T01–T10 端到端用例 | **10/10 隔离端到端通过** + 封存哈希断言通过 | `backend/tests/test_srs_t01_t10.py` | 含真实 SQLite/FastAPI/NetworkX/LangGraph/RunWorker |
| 独立 OS 子进程真实 HTTP/重启 | 业务 10 请求 + 知识 7 请求/CPU BGE 重启 + 队列 7 请求/重启中断 **全通过** | `evidence/step4_2/http_business_smoke.json`、`step4_3/real_knowledge_smoke.json`、`step4_4_04/http_runs_smoke.json` | 全程写 `.tools/` 隔离库，生产库零污染 |
| 实时双服务与双分辨率浏览器 | **8/8 渲染与 DOM 核验通过**（4 入口 × `1366×768` / `1920×1080`） | `evidence/step4_7/browser/browser_check.json` 及 8 张 PNG | 当前前端为 4.5-01 四入口只读骨架；表单/图谱 ECharts/KaTeX 在 4.5-02~04 |
| 冻结独立评测集完整性 | **8/8 文件 SHA-256 未变**（`used_for_tuning=false`） | `eval/knowledge_holdout/seal.json` | 30 题候选仍为 `pending_human_gold_review`，严禁作正式金标准 |
| 10 画像 × A–F 隔离小样本烟测 | **12/12 隔离 harness 通过**（P02/P04 × A–F） | `evidence/step4_7/ablation_isolated_smoke/summary.json` | 仅验证开关独立性、N/A 分母与日志落盘，非真实 LLM 对比 |
| 真实付费 60 规划消融批量 | **0/60 — `NOT_RUN`（缺测）** | `evidence/step4_7/ablation_isolated_smoke/real_planning_60_status.jsonl` | 待用户授权预算并本地配置 `.env` 密钥后执行 |
| 真实付费 30 独立知识问答 | **0/30 — `NOT_RUN`（缺测）** | `evidence/step4_7/ablation_isolated_smoke/real_knowledge_30_status.jsonl` | 待逐题人工金标准核验及费用授权后执行 |

### 实测可视化图表（完全基于真实 XML / JSON 生成）

- 图 1：167 项自动化测试模块分布 — [chart_1_test_coverage.svg](evidence/step4_7/charts/chart_1_test_coverage.svg)
- 图 2：A–F 隔离小样本开关验证、真实缺测矩阵与保守费用上限 — [chart_2_ablation_matrix.svg](evidence/step4_7/charts/chart_2_ablation_matrix.svg)

---

## 二、SRS T01–T10 自动化验收追踪

执行命令（源码根 PowerShell）：

```powershell
& ./.conda/deeptutor/python.exe -X utf8 -m pytest -c backend/pytest.ini backend/tests --basetemp .tools/pytest-step47-final --junitxml=docs/04_development/evidence/step4_7/pytest_results.xml -q
```

| 用例 | 对应测试函数 | 输入与操作 | 实测观测与断言 | 结论 |
|---|---|---|---|---|
| **T01** | `test_t01_zero_budget_rejected_60_to_30_persists_after_restart_keeps_scores` | `minutes=0` → `60` 保存 → 提交核验题 → 改 `30` → 新应用实例重开库 | `0` 返回 422；重启后 `minutes=30` 且 `K06` `answered=1, hits=1` 保留 | **PASS（隔离库）** |
| **T02** | `test_t02_skip_idempotent_retry_and_two_wrongs_issue_unseen_confirm` | 错误1次 + 同键/换键重试 + 跳过1题 + 第2次错 → 抽 `confirm` 卷 | 重试仅计1次；跳过 `correct=None, counted=False`；分母=2；确认卷为未见核验题 | **PASS（隔离库）** |
| **T03** | `test_t03_prerequisite_cycle_blocked_with_nodes_and_cross_chapter_allowed` | 发布 `K06→K30→K06` 环边；随后跨章访问 `GET /graph` 与 `K38` 讲义 | 环被拒 `422 PREREQUISITE_CYCLE` 并提示 `K06`/`K30`、保留原1边；`K38` 跨章讲义 `ready` | **PASS（隔离库）** |
| **T04** | `test_t04_70_minute_draft_vs_60_budget_reports_10_excess_and_repairs` | 60 分钟预算下初稿 70 分钟，修订稿 60 分钟 | Reviewer 事件明示 `10分钟` 超额，单次修订后 `plan` 首日必做合计=60 分钟 | **PASS（隔离端口）** |
| **T05** | `test_t05_valid_citation_traceable_empty_store_and_forged_ref_rejected` | 有效引文回查 `/chunks/{id}`；伪造 `forged_chunk_id`；空库检索 | 有效引文定位 `反向传播 / L1-L5`；伪造引用 `failed`（`CITATION_NOT_RETRIEVED`）；空库 `needs_input` | **PASS（隔离端口）** |
| **T06** | `test_t06_verified_updates_stats_unverified_practice_does_not` | 提交 1 道核验题（`K06`）与 1 道未核验练习（`K29`） | 均返回解析；仅 `K06` 计入正式 `answered=1`，`K29` 保持 `answered=0`、`practice_only` | **PASS（隔离库）** |
| **T07** | `test_t07_confirm_wrong_adjust_then_retest_pass_resume_switches_only_on_accept` | 两错→确认同错因→`adjust`（70→60）→采纳→复测答对→`resume`→采纳 | 对比页显示新旧计划；`resume` 未采纳前原计划不覆盖，采纳后切换 `active_id` | **PASS（隔离端口）** |
| **T08** | `test_t08_retest_wrong_generates_basic_and_decline_keeps_original_plan` | 复测答错→`basic` 候选→用户 `decline` | 候选标 `declined`，`home.active_id` 保持原计划，`/graph` 仍自由可访问 | **PASS（隔离端口）** |
| **T09** | `test_t09_second_review_failure_stops_after_one_revision_with_audit_events` | 初稿 70 分钟与修订稿 70 分钟连续不合格 | `revision=1` 后立即终止（`failed`、`result_id=""`），2 条 reviewer 事件可查，原 `active` 保留 | **PASS（隔离端口）** |
| **T10** | `test_t10_score_persisted_before_timeout_and_retry_keeps_single_attempt` | 提交核验成绩→生成执行超时→迟到线程放行→重放答卷并新键重试生成 | 超时丢弃迟到结果；重试后 `attempt` 总数仍为 `1`、原计划可读、二次生成 `ready` | **PASS（隔离端口）** |

按模块实测统计（总计 167 项，0 失败）：`test_workflow` 22、`test_deepseek` 18、`test_assessment` 16、`test_plans` 16、`test_retrieval` 16、`test_database_profile` 15、`test_reviewer` 14、`test_runs` 13、`test_knowledge_sources_graph` 12、`test_srs_t01_t10` 11、`test_foundation` 6、`test_contract_and_edges` 4、`test_eval_harness` 4。

---

## 三、真实 HTTP、进程重启与双分辨率浏览器实测

1. **真实独立 OS 进程与 HTTP 验证**：
   - `scripts/smoke_business.py`：10 次隔离 HTTP 请求 + 进程终止重启，档案/非正式练习/幂等全部持久化通过；
   - `scripts/smoke_knowledge.py`：真实 CPU BGE 512 维 + 19 片段 Chroma/BM25/RRF，独立双 PID 重开 3 条开发查询排序完全一致，7 次隔离 HTTP 全 200；
   - `scripts/smoke_runs.py`：启动时遗留 `queued` 标 `interrupted`，POST 202 / 同键幂等 / 异内容 409 / 默认 `allow_paid=False` 零网络拦截 / 重启保留终态，全通过；
   - `scripts/verify_foundation.py`：前端/后端/Vite 代理/OpenAPI/Docs/前端模块资源全 200。
2. **双分辨率无头 Edge 浏览器实测**（`http://127.0.0.1:5173`，`1366×768` & `1920×1080`）：

| 入口路径 | 预期实时内容 | 1366×768 | 1920×1080 | 错误横幅 | 截图证据 |
|---|---|---|---|---|---|
| `/` | `学习服务已连接` | 匹配（84,815 B） | 匹配（105,382 B） | 无 | [home_1366x768.png](evidence/step4_7/browser/home_1366x768.png) |
| `/diagnosis` | `能力诊断` | 匹配（83,657 B） | 匹配（87,607 B） | 无 | [diagnosis_1366x768.png](evidence/step4_7/browser/diagnosis_1366x768.png) |
| `/plan` | `知识地图` | 匹配（74,502 B） | 匹配（118,839 B） | 无 | [plan_1366x768.png](evidence/step4_7/browser/plan_1366x768.png) |
| `/learn/K30` | `动手学深度学习`（实测原文回查） | 匹配（79,273 B） | 匹配（91,989 B） | 无 | [learn_k30_1366x768.png](evidence/step4_7/browser/learn_k30_1366x768.png) |

已目视检查 4 张 `1366×768` 截图，导航栏、卡片、状态栏与原文回查区均无溢出遮挡。**限制**：当前前端处于 Step 4.5-01 四入口只读骨架阶段，档案提交、答题交互、ECharts 图谱、采纳按钮与 KaTeX 渲染的完整浏览器交互留待 4.5-02~05 完成后补测。

---

## 四、固定 10 模拟画像、A–F 消融框架与隔离小样本实测

### 1. 10 组固定模拟画像（5 对单变量对照）
版本文件：`eval/planning_profiles/v1.json`（`planning_profiles_v1`，SHA-256 `412995e4dde945513aea08f06a8f7a35b2e271d6687c4fa58afc0965ec2e1e54`）。

| 对照对 | 画像 | 受控单变量 | 目标/天数/预算 | 触发分支 | 预期薄弱点（供分母与 N/A 计算） |
|---|---|---|---|---|---|
| PAIR_1 | `P01` vs `P02` | `K06` 通过 vs 连续两错+确认同错因 | `K30` / 3天 / 60分 | `plan` vs `adjust` | `[]`（N/A） vs `['K06']` |
| PAIR_2 | `P03` vs `P04` | 每日预算 **60 分钟** vs **30 分钟** | `K30` / 2天 / 60 vs 30分 | `adjust` | `['K06']` |
| PAIR_3 | `P05` vs `P06` | 当日已完成 **0 分钟** vs **40 分钟** | `K30` / 2天 / 60分 | `plan` | `['K29']` |
| PAIR_4 | `P07` vs `P08` | 补习后复测 **答对** vs **仍错** | `K30` / 2天 / 60分 | `resume` vs `basic` | `[]`（N/A） vs `['K06']` |
| PAIR_5 | `P09` vs `P10` | 前置 `K29` **未测未知** vs **已通过** | `K30` / 2天 / 60分 | `plan` | `[]`（N/A） |

### 2. A–F 六组独立开关与隔离小样本实测（`eval/ablation_config.v1.json`，SHA-256 `d124bff8...`）
确认 `uniform_postprocessing = false`（不做统一后处理抹平组间差异）。所有原始记录、失败原因、耗时、Token 槽位与输入哈希均已落盘至 `eval/results/isolated_smoke_v1/` 与 `evidence/step4_7/ablation_isolated_smoke/`。

| 组别 | 开关配置（RAG / KG / 画像 / 评审 / 返工） | 隔离小样本（2 画像：P02/P04，非真实 LLM） | 真实付费批量（固定分母 N=10） |
|---|---|---|---|
| **A** | `0 / 0 / 0 / 0 / 0` | 执行 2/10：合规 0、超预算 2、先修满足 0.25、薄弱覆盖 0.00、中位耗时 31.5 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |
| **B** | `1 / 0 / 0 / 0 / 0` | 执行 2/10：合规 0、超预算 2、先修满足 0.25、薄弱覆盖 0.00、中位耗时 31.0 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |
| **C** | `1 / 1 / 0 / 0 / 0` | 执行 2/10：合规 0、超预算 2、先修满足 0.75、薄弱覆盖 1.00、中位耗时 31.5 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |
| **D** | `1 / 1 / 1 / 0 / 0` | 执行 2/10：合规 0、超预算 2、先修满足 0.75、薄弱覆盖 1.00、中位耗时 31.0 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |
| **E** | `1 / 1 / 1 / 1 / 0` | 执行 2/10：合规 0、评审拦截失败 2（禁返工）、中位耗时 39.0 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |
| **F** | `1 / 1 / 1 / 1 / 1` | 执行 2/10：合规 **2/2**、超预算 0、失败 0、先修满足 1.00、薄弱覆盖 1.00、中位耗时 32.0 ms、Token `null` | **缺测（`NOT_RUN`，0/10）** |

> **严正说明**：上表左列仅证明消融框架、独立开关、评分器（含 `N/A` 与超预算/失败保留）及 `reviewed_ports + invoke_workflow` 接线工作正常，**绝不能将其作为真实大模型的消融胜出证据**。真实 60 规划任务与 30 知识问答当前均为 **0 执行（缺测）**。

### 3. 30 题独立知识问答现状（固定分母 N=30）
- 封存校验：`eval/knowledge_holdout/seal.json` 内 8 个文件 SHA-256 **100% 一致**，`eval/knowledge_holdout/v1.pending.json` 未被改动、未用于任何参数调优。
- 正式指标：`Hit@5` = **缺测**、`答案正确率` = **缺测**、`引用有效率` = **缺测**、`超时/漏答` = **缺测**（状态：`NOT_RUN_PENDING_GOLD_REVIEW_AND_PAID_AUTH`）。待逐题人工核验金标准并冻结正式 `v1` 后，再按 30 题固定分母执行正式评测。

---

## 五、真实付费批量实验成本估算与授权范围

基于 2026-12-26 核对的官方 `deepseek-flash`（非思考模式 `thinking=disabled`）峰时标价（未缓存输入 `$0.30 / 1M tokens`、输出 `$1.20 / 1M tokens`，低谷更低，最终以实际服务端 `usage` 与账单为准）：

| 授权批次 | 任务数 | 预计请求次数 | 保守输入 Token | 保守输出 Token | 峰时保守上限费用（USD） | 前置条件 |
|---|---:|---:|---:|---:|---:|---|
| 4.4-01 单次连通烟测 | 1 | 1 | ≤ 300 | ≤ 64 | **< \$0.01** | 本地 `.env` 填 Key + 单次授权 |
| 60 规划消融批量（A–F × 10 画像） | 60 | 150 | 338,000 | 68,500 | **\$0.1836** | 4.4-01 烟测通过 + 规划批量授权 |
| 30 独立知识问答批量 | 30 | 60 | 144,000 | 27,000 | **\$0.0756** | 须先人工逐题核验 `v1.pending.json` 金标准 + 问答批量授权 |
| **合计（60 规划 + 30 问答）** | **90** | **210** | **482,000** | **95,500** | **\$0.2592** | 建议授权硬上限 **\$0.39 USD**（含 1.5× 冗余，无自动重试） |

---

## 六、关键边界与待办项

1. **未达标规模项如实保留**：正式核验题仍 0 道（目标 80 道）；已批准教材 1 节（19 片段）与 2 条先修边（目标 3–5 套资料、50–100 正式边）；30 题候选待人工逐题审核。
2. **评测性质限制**：10 组模拟画像与 30 道问题仅检验系统内容、路径与约束满足度；真实学生长期学习效果须另行设计前后测实验。
3. **下一步可选路径**：
   - 继续零费用推进前端业务交互：**Step 4.5-02**（首页档案表单与能力诊断答题页）→ 4.5-03/04/05；
   - 或在本地 `.env` 填好 Key 后，先授权 **< \$0.01** 的 4.4-01 单次烟测，再视结果分批授权 60 规划消融（\$0.1836 上限）。
