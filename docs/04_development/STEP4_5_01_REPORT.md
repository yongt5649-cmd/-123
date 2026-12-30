# Step4.5-01 前端四入口骨架、暖黄设计 Token 与五类公共状态

2026-12-26。在 Step 4.4-04 持久队列与 12 条原契约路径全部上线并补齐独立进程重启冒烟（`scripts/smoke_runs.py`）后，推进下一项未完成 P0 任务 **Step 4.5-01**。本轮未新增 npm 依赖，未触发任何付费模型调用，不预填任何模拟档案、试卷或计划。

## 实现摘要

1. **全量契约类型与 API 客户端**：
   - 新增 `frontend/src/types/api.ts`，完整定义原 OpenAPI 12 条路径的请求/响应接口、三字段 `ApiErrorBody`、七章课程目录及五类公共界面状态枚举 `UiState`（`empty` / `loading` / `ready` / `needs_input` / `error`）。
   - 扩展 `frontend/src/api/client.ts`，保留既有 `fetchHealth` / `healthErrorMessage` 兼容接口，补齐 12 条 `/api/v1` 强类型调用封装、统一 `parseApiError` 与 `makeIdempotencyKey`。
2. **暖黄设计 Token 与五类公共状态组件**：
   - 在 `frontend/src/style.css` 沉淀暖黄/深蓝/浅底设计变量（`--dt-ink`、`--dt-nav-bg`、`--dt-accent`、`--dt-warm-bg`、`--dt-bg`、`--dt-surface` 等）及 1366×768 / 1920×1080 响应式布局。
   - 新增 `frontend/src/components/StatePanel.vue`，统一展示「初始空状态 / 处理中 / 已完成 / 待补充 / 加载失败」五类中文状态与可操作重试入口。
3. **四入口真实路由与只读数据接入**：
   - `frontend/src/router/index.ts` 注册 `/`（`HomeView`）、`/diagnosis`（`DiagnosisView`）、`/plan`（`PlanView`）、`/learn/:id`（`LearnView`）四个真实业务路由。
   - 所有入口当前仅做只读 `GET` 访问（`/health`、`/home`、`/graph`、`/chunks/{id}`），严禁在浏览时触发生成；无档案/无核验题/未入库章节均如实展示空状态或待补充提示；`/learn/K30` 可实时点击已发布 19 个片段回查原文定位与固定版本。

## 实测证据

- `npm.cmd --prefix frontend run build`：`vue-tsc --noEmit` + `vite build` 474 ms 通过（1677 模块，`dist/index.html`、`dist/assets/index-*.css`、`dist/assets/index-*.js`）。
- 实时 Vite 路由与模块核查：`docs/04_development/evidence/step4_5_01/frontend_routes_check.json`（`/`、`/diagnosis`、`/plan`、`/learn/K30` 及 6 个 Vue/TS 模块全部 HTTP `200`）。
- 基础通信与代理校验：`docs/04_development/evidence/step4_5_01/http_healthy.json`（`mode=healthy`，前后端/代理/Docs/OpenAPI 均 `200`）。
- 后端全量回归：`152 passed in 11.67s`；另补齐 4.4-04 独立进程重启冒烟 `scripts/smoke_runs.py`（证据 `docs/04_development/evidence/step4_4_04/http_runs_smoke.json`，`paid_calls=0`）。

## 未验证范围与下一项任务

- **未验证范围**：尚未执行无头/真实浏览器交互点击、1366×768 与 1920×1080 视觉截图核对（归属 4.5-05）；档案保存表单与答题提交（4.5-02）、计划对比/ECharts/Agent 事件与采纳（4.5-03）、Markdown/KaTeX 讲义与复测分支（4.5-04）尚未实现；真实 DeepSeek 烟测与语义联调仍待单独授权。
- **下一项可执行代码任务**：**Step 4.5-02（首页学习档案表单保存、能力诊断初测/确认卷抽题与答题判分交互，全链路接真实 API 与刷新恢复）**。
