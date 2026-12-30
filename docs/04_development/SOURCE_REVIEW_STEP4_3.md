# Step4.3 人工审核包（原稿及审核结果）

**审核结果：用户已在当前会话明确回复“已人工核验，同意发布这一节和两条关系”。** 实际审核记录另存data/manifests/sources.approved.json、graph.approved.json及evidence/step4_3/human_approval.json。下文保留原待审核说明供追踪；仅本包单节和两条关系获批，其他55边、题库、30题参考答案不在此次审核范围。

本包包含一节候选教材和两条有出处的候选关系，供用户实际审核；没有代填审核人或审批结论。原57条候选边仍保留，未把此子集当作全量审核完成。

## 候选来源

《动手学深度学习》中文仓库，章节《前向传播、反向传播和计算图》。作者Aston Zhang、Zachary C. Lipton、Mu Li、Alexander J. Smola及中文社区贡献者。

- [固定版本原文](https://github.com/d2l-ai/d2l-zh/blob/e6b18ccea71451a55fcd861d7b96fddf2587b09a/chapter_multilayer-perceptrons/backprop.md)
- [同一版本的仓库LICENSE](https://github.com/d2l-ai/d2l-zh/blob/e6b18ccea71451a55fcd861d7b96fddf2587b09a/LICENSE)：实际文件为Apache-2.0；人工复核其对本节文字的适用范围及保留署名/许可要求，不以网站其他版本的条款替代此固定版本。
- 本地原文：`data/raw/d2l_backprop/e6b18ccea71451a55fcd861d7b96fddf2587b09a/backprop.md`，9420字节；SHA-256为`e6b31815c5106ba82553a7656e1cc73aa0a82650aba527714cd2cc490981faa4`。
- 本地许可同目录LICENSE，11357字节；SHA-256为`b40930bbcf80744c86c46a12bc9da056641d722716c378f5659b9e555ef833e1`。
- 预览`data/processed/backprop.preview.json`，19个片段，保留标题与原文行号。只做换行规范化及组织分块；公式完整保留，不渲染或执行代码。不抓取图片，原图相对链接仍指向上游，正文推导可回查。
- 清单`data/manifests/sources.pending.json`的review为null；知识点标签K06/K29/K30为本节粗粒度候选标签，不表示每个片段都深入覆盖三点。

## 两条候选关系

| src → dst | 类型 | 依据 | 需要人工判断 |
|---|---|---|---|
| K06链式法则 → K30反向传播 | requires_before | 原文L67–88以链式规则定义并推导反向传播 | 是否构成严格先修，方向是否正确 |
| K29计算图 → K30反向传播 | requires_before | L56–64解释依赖图，L83–88从计算图结果反向推导参数梯度 | 是否构成严格先修，方向是否正确 |

机器已验证这两条无环、ID有效；这不代替教学判断。文件`data/manifests/graph.backprop.proposed.json`中两条review仍为null。

## 审核后如何记录

依据已确认SRS“人工审核教材许可、关系方向、题干与标准答案后方可启用”，仅在用户实际审核通过后才填写真实reviewer、带时区reviewed_at及范围说明；另存`*.approved.json`，保留pending原稿。只发布获批子集，不顺带发布其他55条候选关系。
如果用户只同意教材而未认可关系，分别处理；如果尚未审核，正式SQLite原文/边及活动索引保持不发布，隔离真实模型冒烟结果可单独验收。本包不包含核验题，原题库仍为0。
