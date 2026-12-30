$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$projectRoot = Split-Path -Parent $PSScriptRoot
$recordFile = Join-Path $projectRoot '.tools/dev_processes.json'
if (-not (Test-Path -LiteralPath $recordFile)) {
    Write-Output '没有本轮后台开发进程记录。前台启动的服务请在各自终端按 Ctrl+C。'
    exit 0
}
$records = Get-Content -LiteralPath $recordFile -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($record in $records) {
    $targetProcess = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
    if ($null -eq $targetProcess) { continue }
    # 只停止本项目记录的进程，并核对启动时间和解释器，避免 PID 被重用后误停其他程序。
    if ($targetProcess.Path -ne $record.executable -or $targetProcess.StartTime.ToUniversalTime().ToString('o') -ne $record.started_utc) {
        Write-Warning "进程 $($record.pid) 身份已改变，未停止。"
        continue
    }
    Stop-Process -Id $record.pid
    Write-Output "已停止本项目 $($record.role) 服务。"
}
