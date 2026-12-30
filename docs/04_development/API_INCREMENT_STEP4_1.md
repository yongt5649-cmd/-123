# Step 4.1 接口增量

未改 `docs/03_design/attachments_v1/design/openapi.json`。原12条业务路径仍是后续实现目标，当前并未实现，访问返回404，不能用占位成功响应代替。
新增 `GET /api/v1/health` 作为API进程存活检查，HTTP200、Cache-Control:no-store，无请求体，无模型/数据库初始化行为。

| 字段 | 含义 |
|---|---|
| status / service / version | API存活状态ok、DeepTutor API、当前实现版本0.1.0 |
| checked_at | 本次检查的UTC时间，不是固定示例值 |
| uptime_seconds | 当前进程从创建应用起的单调时钟秒数 |
| checks.api | available，表示此接口可响应 |
| checks.database | 文件不存在为not_initialized；存在则not_checked，不能据此宣称数据库可用 |
| checks.model | not_enabled，本阶段没有模型连接能力，即使填Key也不启用 |

错误统一 `{code,message,retryable}`。实现了404/405、Pydantic422、异常500与CORS预检拒绝400，不回显原请求参数或异常内容。
FastAPI自动文档在 `/api/v1/docs`，运行时Schema在 `/api/v1/openapi.json`；本轮导出为 `openapi_step4_1.json`，只列当前真实健康接口。
原契约以servers=/api/v1加相对路径表达；运行时导出使用完整/api/v1路径，不要再次拼接重复前缀。
前端Axios只请求相对 `/api/v1/health`；Vite将/api代理到根.env配置的本机APP_HOST/APP_PORT。无前端Key、无模型网络请求。
浏览器直连API时，只允许配置的FRONTEND_ORIGIN通过CORS。开发代理与CORS用途不同：代理简化同源访问，CORS处理明确授权的跨源访问。
