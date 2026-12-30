# Step4.2 数据库与业务协议

保留原schema.sql、openapi.json与CSV。运行时现有8条路径：上一阶段health，以及本阶段原契约内7条业务路径。
尚未实现graph、runs、runs/{id}、lessons/{id}、chunks/{id}，没有伪造生成成功响应。当前完整运行Schema导出为openapi_step4_2.json。

| 方法/路径（/api/v1） | 行为 |
|---|---|
| PUT /profile | 严格正整数days/minutes、有效goal；同值不增rev；改动保留成绩/计划/完成记录 |
| GET /home | 无档案时profile=null；42点统计answered/hits、最近有效错因/时间；active_id为空表示无计划 |
| POST /papers | 必需Idempotency-Key；initial15题，confirm/retest1题，practice1题；正式卷只用核验题 |
| POST /papers/{id}/answers | 按试卷快照评分；提交或跳过后不可改答；同答重试返回原反馈，不重复更新 |
| GET /plans/{id} | 比较当前生效与所选版本，第一份current=null |
| POST /plans/{id}/decision | accept/decline；只有ready任务且parent/base_rev仍匹配才采纳；拒绝不动原计划 |
| PUT /tasks/{id}/completion | 仅JSON true；当前生效必做任务可完成；重复不计时，历史ID保留 |

请求和成功响应字段沿用原契约，无新公开任意题目/计划上传接口。原契约中的整数范围补充SQLite有符号64位上限，防止持久化溢出；布尔、字符串数字、浮点不当正整数接受。
POST请求键为1–128个非空格ASCII字符，推荐UUID。全receipt表作用域，相同键不同方法/路径/规范化JSON内容返回409；只保存成功响应，错误事务回滚。相同键返回的是原操作回执，不代表后续最新状态，客户端应GET/home刷新。

## 内部JSON模型（不增加表）

- question.payload：schema_version=1、prompt、options字典、answer、causes、explanation、review。核验题必须含审核人/时间/来源/说明，CLI还需--allow-verified显式确认；程序不能证明人工审核真实性。
- paper.items：schema_version、concept、完整QuestionSnapshot数组、responses字典。未核验练习反馈只存responses和receipt，不写attempt或正式画像；标准答案/错因不出现在取卷响应。
- plan.body：schema_version、reason、days、deferred，任务ID唯一且跨版本同ID定义不变。deferred表示本轮不必做，选学/顺延说明写criterion，不新增optional字段。
- run.snapshot：本阶段为计划存储定义RunContext，记录kind/goal/days/minutes/schedule_date/trigger_id/index_version。后续编排据此扩展；本阶段没有对外创建run或运行Agent。

PlanService.store_candidate仅供受信的后续编排层使用，需要已有running/ready任务，先查快照与预算/已发布先修约束；没有公开任意计划写入接口。测试中run/候选全在隔离库，不冒充模型结果。

## 分流枚举与状态语义

answer.next：continue、confirm、needs_input、adjust、keep_path、resume、basic、practice_only。只是确定性后续动作，不表示模型或Agent已经执行。
初测范围取目标及正式edge先修闭包，按未测点优先轮换。候选CSV不自动发布，所以当前正式库仅有目标范围，后续4.3审核发布关系后才能扩展正式先修范围。
确认/复测题必须未在任何已发试卷中出现，不仅仅是“尚未作答”；同考点未答确认卷复用，防止连续点击发多卷。
跳过是本卷终态，重练开新卷。跳过不计错、不增加answered、不改变两错序列，但正式答卷状态变动会递增rev，使旧候选快照失效。
连续两错只建议确认；确认错误且明确错因与上次一致才adjust；无错因/错因不同needs_input；复测正确resume、错误basic。没有永久掌握字段。

## 时间、历史与迁移

时间戳存UTC；每日已用分钟按learning_timezone（默认Asia/Hong_Kong）归属日统计。run.snapshot.schedule_date确定课程第1天日期；过期日期候选拒绝。
预算扣除当日已完成分钟后仅安排未完成任务；预算降低至已用量以下时保留历史，当天不加课，允许顺延到后日。完成记录FK仍指向原计划，稳定ID不能重定义内容/用时/标准。
数据库每连接启外键，读连接mode=ro，写连接mode=rw且BEGIN IMMEDIATE。初始化用原DDL逐语句执行、种子导入及application_id/user_version=1同事务；重复只校验，不覆盖未知/未来版本或漂移结构。
没有新增业务表或改原触发器。历史保护由原attempt UPDATE触发器与无删除/重写入口的服务层共同实现，不声称能防止数据库管理员直接DELETE或改SQL。

主要业务错误：DATABASE_NOT_INITIALIZED/SCHEMA_VERSION_MISMATCH（503）、QUESTION_BANK_INSUFFICIENT（409）、IDEMPOTENCY_CONFLICT/ANSWER_IMMUTABLE/STALE_PLAN/STALE_PARENT（409）、BUDGET_EXCEEDED/PREREQUISITE_NOT_SATISFIED（422）。格式仍为code/message/retryable。

## 人工准备题库的文件格式

UTF-8 JSON顶层为数组，每项结构如下。此例只说明格式，**未人工核验，不是正式题库**；请在自己准备的文件中填写实际题目和来源。

```json
[
  {
    "id": "practice_format_v1",
    "main": "K06",
    "verified": false,
    "payload": {
      "schema_version": 1,
      "prompt": "格式示例：y=(2x+1)^2，求dy/dx。",
      "options": {"A": "2(2x+1)", "B": "4(2x+1)"},
      "answer": "B",
      "causes": {"A": "遗漏内层导数"},
      "explanation": "外层导数乘内层导数；此示例尚未人工核验。"
    }
  }
]
```

若经真实人工核验，将verified置true，并在同项增加与payload并列的review对象，包含reviewer、带时区的reviewed_at、source、note（全部使用真实值，勿复制虚构审核人）。同ID内容必须一致，修订新建ID。

```powershell
# 先准备自己的题库文件；初始化不会清空现有库
& ./.conda/deeptutor/python.exe scripts/init_database.py
& ./.conda/deeptutor/python.exe scripts/import_questions.py <题库文件路径>
# 仅当文件中的核验记录真实存在时，对核验题导入增加 --allow-verified
```

CLI一次验证整个文件，在同一事务中导入；任何失败回滚本批次。命令中的路径为需替换的占位符，不直接复制尖括号运行。日常验收优先使用隔离临时库，不将格式示例写入正式库。
