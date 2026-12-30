$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$projectPython = Join-Path $projectRoot '.conda/deeptutor/python.exe'
if (-not (Test-Path -LiteralPath $projectPython)) {
    throw '未找到项目 Python 环境，请先完成 README 中的环境创建步骤。'
}
& $projectPython (Join-Path $PSScriptRoot 'run_backend.py')
exit $LASTEXITCODE
