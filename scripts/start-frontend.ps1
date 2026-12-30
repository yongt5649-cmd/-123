$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $projectRoot 'frontend')
try {
    & npm.cmd run dev
    $result = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $result
