# 环境与硬件实测

2026-12-26，Asia/Hong_Kong。只读检查；未修改系统配置、全局变量或现有 Conda 环境。
以下主表保留Step4.0初始快照；Step4.1的新环境与运行验证见文末补充。

| 项目 | 实测结果 | 解释 |
|---|---|---|
| OS | Windows 11 专业工作站版 10.0.26300 | 由 Win32_OperatingSystem 复核；platform 返回 Windows-10 是版本字符串习惯，不能据此判成 Windows10 |
| CPU | Intel Core i7-14650HX，16核24线程 | CIM 与 psutil 核数一致 |
| RAM | 34,124,718,080 bytes，约31.78 GiB | 抽样可用约18 GiB，随进程变化 |
| GPU | RTX 4060 Laptop，8188 MiB | NVIDIA 驱动621.40；CUDA UMD13.5只是驱动支持信息 |
| CUDA | 驱动可见，未测新环境工具链 | 未创建新环境，不能宣称 CUDA Toolkit / 新PyTorch可用 |
| 工作盘 | 空余423,020,277,760 bytes，约393.97 GiB | 盘总量约953.87 GiB；C盘约67.86 GiB、D盘约452.87 GiB空余 |
| Git | 2.55.0.windows.3 | 初始工作区无 .git；本轮未初始化/提交/推送 |
| Node/npm | v24.18.1 /11.16.0 | Node已存在；PowerShell可用npm.cmd避开脚本策略差异，未更改策略 |
| Conda | 25.11.1 | 发现base、Agent、DHwork、audio_env、cpp、dl、fastapi-study；无deeptutor |
| 默认python | C:\Python314\python.exe，3.14.6 | py也指向3.14；提升权限执行时PATH可能转向base，必须用已确认绝对解释器 |
| base / dl | 3.13.9 / 3.10.22 | 仅查询；dl自带NetworkX3.4.2、psutil，用于只读交叉检查 |
| Docker | CLI29.6.2；引擎连接失败 | 缺少docker_engine管道，配置读取也受沙箱限制；不主动启服务，属于P1 |
| WSL2 | 状态查询E_ACCESSDENIED | 不能据此认定未安装；不影响原生Windows P0 |
| PDF工具 | PyMuPDF1.26.7，工作区.tools/pdf_review | 独立安装约18.4MB wheel；非业务依赖，没有写base/dl |
| 浏览器自动化 | 本轮无运行中的业务UI可测 | 已用PDF渲染审查10页，未把静态图视为浏览器E2E |

## 网络与权限经历

沙箱内 CIM 与普通网络访问被拒；经只读权限提升后 CIM 可用。官方 PyPI 经现有代理出现 TLS/连接中断；通过单个 Python 进程内 ProxyHandler({}) 直连官方源成功下载 PDF wheel 和依赖元数据。
未输出代理地址/凭据，未改系统代理/证书/防火墙，不应把单次直连成功等同 Conda/npm/模型下载均可用。
Step4.1应先小型元数据连接检查，再决定环境安装方式。若网络策略变化，记录错误并只请求所需最小权限。

## 后续复查命令（PowerShell）

```powershell
Get-Command python,conda,git,node,npm,docker,wsl,nvidia-smi
python -c "import sys; print(sys.executable); print(sys.version)"
conda env list --json
Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors
Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,TotalVisibleMemorySize,FreePhysicalMemory
Get-PSDrive -PSProvider FileSystem | Select-Object Name,Used,Free
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
git --version
node --version
npm.cmd --version
docker --version
docker info --format '{{json .ServerVersion}}'
wsl --status
```

环境解释器路径属于本机实测证据，运行脚本不得硬编码这些盘符/用户名。
后续环境默认以Conda名称定位；若托管权限限制全局环境目录，可在工作区 `.conda/deeptutor` 使用 prefix，记录与名称方案的差异，不改Conda全局envs_dirs。

## Step4.1 环境补充

已按prefix方案在项目`.conda/deeptutor`创建Python3.11.18，缓存`.conda/pkgs`。使用官方conda-forge，classic单次解算，20个Conda包下载约37.15MB；没有改全局solver/channels。
已安装并测试最小Web依赖，运行闭包16包/开发闭包25包；记录在backend锁文件。Starlette1.11.2测试适配使用httpx2 2.18.2。
前端安装100个本机适用npm包（lock含其他平台可选包），官方生产依赖审计0已知漏洞；Node/npm本身未升级。
原7环境Conda元数据与pip RECORD的SHA-256指纹与创建前完全一致，详见evidence/step4_1/conda_guard_result.json。
双服务仅监听本机5173/8000。HTTP与重启验证通过，浏览器访问宿主与原生管道不可用，未进行UI/截图验证。
Git已初始化，空仓库备份保留在.tools。因账户归属出现过沙箱刷新错误，经用户上下文恢复后普通终端恢复；未修改全局Git配置或系统权限。
