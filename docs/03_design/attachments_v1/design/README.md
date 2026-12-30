# DeepTutor 设计附件 V1.0

在本目录执行 python check.py 即可用 Python 3.11 标准库在内存中验证建表、导入、前置关系无环、部分约束和接口文件基本结构。不会打开业务数据库。schema.sql 用于全新空库，每次建立连接还要开启外键。

openapi.json 是拟实现的接口契约。CSV 使用带 BOM 的 UTF-8。requires_before 的 src 先于 dst，related 视作双向，applied_to 表示用于。图谱为人工复核前的草案，正式启用前逐条补齐来源并审核。check.py 的空题干和空计划只用于数据库约束测试。此包不含后端服务、教材原文、生产题库或真实评测数据。
