# Step4.4-01 DeepSeek客户端

2026-12-26。用户已验收4.3，按开发计划推进下一项未完成子阶段4.4-01。客户端实现/隔离协议测试完成；真实API小样本尚未执行，不能标记此子阶段全验收。未开始LangGraph、Reviewer或持久队列。

## 实现与边界

`backend/app/agents/deepseek.py`使用项目已有HTTPX，不安装新依赖、不改原架构/DDL/API，也不改冻结检索代码。单次显式授权调用，官方HTTPS主机白名单，不跟随重定向、不读取系统代理、不自动重试。配置缺失或未授权在发请求前停止；只使用本地SecretStr密钥。
请求明确JSON对象、JSON Schema和disabled thinking；响应只提取content，从不返回或存储reasoning_content。空白、截断、非法JSON、严格Schema不符、错误Token元数据均拒绝；429/5xx/超时/网络错误分类但不偷偷重发。HTTP错误正文不回显，模型输出/异常原文不写日志；客户端不持数据库连接。
成功及可解析内容失败保存服务端Token用量、模型和耗时；网络或协议不明时usage未知，不臆造0 Token/0费用。连接/读取超时与响应大小有界；此处不是4.4-04的排队起计180秒硬截止状态机。

隔离MockTransport覆盖请求协议、错误/空白/截断/结构、用量、无授权/缺配置/端点防护、无自动重试及隐藏字段丢弃；这些不是模型真实运行记录。全量测试结果见evidence/step4_4_01/pytest.log及XML，包含原85项回归。

## 官方核对与单次实测准备

当前官方模型为deepseek-flash；非思考模式需显式禁用默认思考。[模型/价格](https://api-docs.deepseek.com/quick_start/pricing/)、[JSON模式](https://api-docs.deepseek.com/guides/json_mode/)、[思考开关](https://api-docs.deepseek.com/guides/thinking_mode/)。核对日期2026-12-26，不沿用旧deepseek-chat名称或旧价格。
官方Flash峰时每百万输入（未缓存）$0.30、输出$1.20；低谷更低。准备的烟测只发极短连通文字/小Schema，输出限制64 token，30秒、最多一次、不自动重试、不传学习记录。保守预计费用低于US$0.01；该额度仅覆盖这一次，非批量/Agent流程授权。最终以真实usage和账单为准。
AGENTS要求付费API前说明费用并确认，尚未获得本轮费用授权，所以未执行真实调用；密钥/模型仅由用户本地填写，不在聊天索取/显示/覆盖.env。授权后若本地Key仍缺失，会先明确报未配置，不发送请求。

```powershell
& ./.conda/deeptutor/python.exe scripts/smoke_deepseek.py
# 明确授权后，本地.env填写DEEPSEEK_API_KEY和DEEPSEEK_MODEL=deepseek-flash
& ./.conda/deeptutor/python.exe scripts/smoke_deepseek.py --allow-paid
```

第一条不会访问网络；第二条只有授权和配置均具备才应运行。现有GET及服务启动均未接入付费调用，已验收功能保持原流程。下一步完成真实烟测后才将4.4-01标全完成，再推进4.4-02 LangGraph；本轮等待代码验收及单次实测授权。
