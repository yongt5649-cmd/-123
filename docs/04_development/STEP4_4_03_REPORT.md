# Step4.4-03 Reviewer校验与修订

2026-12-26。用户已验收4.4-02并授权下一子阶段。本轮校验框架及隔离端到端验证完成；真实语义模型评审尚待单独费用授权/本地配置，不能声称教学效果已验证。持久队列仍属于4.4-04。

## 实现

`backend/app/agents/reviewer.py`提供reviewed_ports，将已验收五节点控制流与确定性校验、语义判定接合。每次invoke独立评审会话，无默认成功，无数据库写权限。

1. 读取最新档案检查base_rev及目标/天数/分钟是否仍一致，过期拒绝。
2. 复用validate_plan校验每天预算/当日已用时、日期与天数、任务ID历史及已发布先修。失败优先revise_plan，明确错误及超出分钟，不允许模型覆盖程序否决。
3. Tutor使用受信装载器取得固定index_version的实际召回。将这批片段交给Tutor后缓存，Reviewer不重新检索。每条结论引用必须属于这批最终召回且与SQLite原文/标签一致。
4. 引用资格通过后，逐结论检查原文支持及难度。ClaimAssessment严格限定claim_no/supported/difficulty/reason，遗漏、重复或越界结论号拒绝；不支持、太难、太易或unknown要求修订内容，不能默认接受。
5. 语义评审通过仍仅draft_ready；发布/采纳事务和用户决策不在此模块中。程序预算失败先修计划，重新生成配套内容再审；两种修订路径使用同一revision，第二次不合格停止。失败不修改原计划、成绩或完成记录。

`semantic_deepseek`连接现有客户端，显式allow_paid，输出简短可核验判定而非隐藏推理；模型等待不持SQLite事务。真实语义支持/难度是模型判断，不包装为可由关键词规则证明的结论。未知学习状态不能推成永久掌握，现阶段不新增未经设计的能力分数/难度等级表。
`role_ports.py`接收受信证据覆盖时使用该批片段，避免再次检索，同时去掉内部重复字段，避免重复发送原文。此为Agent端口修订，未更改冻结RAG算法或30题候选。

## 真实验证

**139 passed in 11.84s**：原125项回归+14项新测试，真实SQLite和LangGraph，语义判断均为明确标记的隔离夹具。证据在evidence/step4_4_03/pytest.log与pytest_results.xml。

- 70分钟对60预算明确超10，修改为60后重新检查通过。
- 两次超预算或先修不满足终止，不调用语义评审覆盖失败。
- 预算修订消耗额度后，内容仍不支持即停止，不再增加返工。
- 语义不支持、too_hard/too_easy/unknown均触发内容修订。
- 伪造引用、索引错版、漏审结论、过期档案被拒绝。
- 自由选学讲义可独立审查；失败时原active计划和progress保留。

这些测试证明校验/分支接线，不证明真实模型能准确判断难度或支持程度。原始题库0、教材范围及人审金标准缺口不变；不宣称T01–T10全部通过。
开发服务原先已退出，初次通信被拒；检查8000/5173空闲后隐藏启动本项目服务，最终前端/后端/代理/文档/模块200，见http_healthy.json。未做浏览器E2E或修改前端源码。pip check通过；无新依赖/模型下载，无付费API请求。

## 原理与下一步

程序处理可计算约束，语义评审处理原文支持和难度；两者必须同时通过，不能让模型的accept跳过确定性规则。引用存在也不够，必须是Tutor实际收到的召回。一次修订是业务预算，不是网络自动重试。
代码没有自动落生产候选；后续发布时仍需重新CAS，防止语义评审期间档案改变。4.4-04将实现可信快照/run创建、持久事件、排队起计180秒、迟到丢弃、重启中断与API。真实DeepSeek烟测/完整语义联调继续待单独授权。

```powershell
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests -q
& ./.conda/deeptutor/python.exe scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_4_03
```

本轮等待Reviewer框架与隔离验证验收，不进入4.4-04，不把隔离语义夹具写成生产Agent事件。
