# Step 4.1 工程初始化交付记录

日期：2026-12-26，Asia/Hong_Kong。用户已确认4.0并授权初始化。本阶段工程与HTTP基础通信已完成，等待用户验收；浏览器自动化受工具宿主故障限制，未做视觉/交互验收。

## 实际交付

- 项目内独立Conda `.conda/deeptutor`，Python3.11.18，官方conda-forge安装20个最小环境包，解算下载约37.15MB，包缓存也在本项目。
- FastAPI0.168.5、Pydantic2.14.4、pydantic-settings2.16.4、Uvicorn0.58.0；pytest9.2.0、httpx2 2.18.2用于测试。运行依赖闭包16包，开发闭包25包，全部固定版本。
- Vue3.5.48、ElementPlus2.14.10、Router4.6.5、Axios1.23.0、Vite8.4.6、plugin-vue6.1.2、TS5.9.3、vue-tsc3.4.4；package-lock保存完整解析和完整性哈希。
- 后端health/自动文档/统一错误/CORS/UTF-8根.env加载；前端基础中文页面、四路由、健康请求、加载/失败/重试与未开放状态。
- 启动、停止、HTTP验证、依赖锁定和既有环境保护脚本；README与开发约定更新。
- Git已初始化，无提交/远程推送；.env、环境、缓存、数据库、模型和node_modules被忽略。

## 验证结果

| 检查 | 真实结果 | 证据（evidence/step4_1/） |
|---|---|---|
| Python环境 | 项目prefix解释器3.11.18 | conda_create_classic.json、environment-win64.lock.txt（根目录） |
| 既有环境保护 | 原7环境Conda元数据与pip RECORD指纹均一致 | conda_before.json、conda_after.json、conda_guard_result.json |
| Python依赖 | pip check无冲突，锁文件本地dry-run无需新增包 | pip_check.log、pip_lock_replay.log、pip_freeze_all.txt |
| 后端测试 | 6 passed，最终无弃用警告，约0.71秒 | backend_pytest.log |
| 前端检查 | vue-tsc通过，Vite生产build通过；JS约208KB、CSS约42KB | frontend_build.log |
| 依赖审计 | npm生产依赖报告0个已知漏洞 | npm_audit_runtime.json（不代表无未知漏洞，未做全量dev审计） |
| 后端离线 | Vite首页200，代理health502 | http_backend_down.json |
| 后端启动后 | 直连health200，Vite代理health200，UTC/uptime实时；not_initialized/not_enabled | http_healthy.json |
| 前端资源/文档 | Vite客户端模块与main.ts200；docs/OpenAPI200；错误404为统一JSON | http_healthy.json、openapi_step4_1.json（上级目录） |
| 后端重启 | 核对项目PID/时间/解释器后成功重启，health uptime重置，代理仍200 | backend_restart_verified.log、backend_restart_verified_error.log、http_healthy.json |
| 浏览器视觉/交互 | 未执行；访问宿主与原生管道不可用 | 下文限制说明 |

测试覆盖无Key启动、健康时间与无建库副作用、CORS来源限制、404/405/422/500错误协议与敏感值不回显、UTF-8 dotenv/环境变量优先级/SecretStr、相对路径独立于cwd、自动文档Schema。
不把这6项测试算作业务T01–T10，也不把HTTP代理测试算作浏览器按钮点击测试。

## 排查与取舍

1. libmamba在两个官方源均误报找不到pip，原始日志保留；单次classic solver解算成功。没有修改全局solver/channels。
2. 默认沙箱网络无法访问官方源，使用已授权的单进程直连下载，未改系统代理、TLS验证或证书。
3. 当前Starlette推荐httpx2；首轮旧httpx测试适配出现弃用警告，核查安装源码后改用httpx2并移除本项目的旧httpx/httpcore，最终测试无警告。没有修改其他环境。
4. 新Git目录的沙箱账户归属曾导致终端/浏览器kernel的setup refresh错误。将本轮空仓库元数据完整备份到.tools，再由用户上下文恢复，普通终端恢复。没有改全局Git信任或系统权限，备份仍保留。
5. 后续浏览器工具明确返回`The browser access host is unavailable`，原生管道也不可用，因此未取得截图，没有声称页面布局或重试按钮已实测。
6. 重启测试暴露PowerShell5 JSON数组包装问题，首次重启尝试未停止原进程并遭遇端口占用。随后规范化记录、启用严格模式/终止错误，核对身份后正确重启；失败日志仍保留，最终证据文件以verified命名。

## 运行与验收

本轮后台服务保留用于验收：前端 `http://127.0.0.1:5173`，API文档 `http://127.0.0.1:8000/api/v1/docs`。
若本机进程后来退出，按根README的两个终端命令重新启动；端口占用会明确失败，不自动换到未知端口。
建议用户实际打开首页：应显示“学习服务已连接”；点重新检查刷新检查时间；导航至其余三入口显示尚未开放；停止后端后重试应显示连接失败，重启后重试应恢复。当前尚未执行这些浏览器动作。
本轮后台进程可用 `./scripts/stop-dev.ps1` 停止，脚本只处理本项目记录且启动时间/解释器匹配的进程；自行前台启动则Ctrl+C。

## 边界与下一步

没有业务数据库、题库、学习档案、画像/判分、计划管理、RAG、Embedding、LangGraph、模型调用或正式实验。没有下载模型或使用付费API。
Step4.2前需冻结跳过题恢复语义、非正式练习反馈留存、选学与延期任务字段（DESIGN_REVIEW的D04/D06/D09）。本阶段未擅自更改原数据库/API基线。
完成后等待用户验收，不自动进入Step4.2。
