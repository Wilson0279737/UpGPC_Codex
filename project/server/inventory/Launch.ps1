param([switch]$OpenDashboard)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'UpgradeGamingPCs\Inventory'
$sessionLink = Join-Path $root 'data\open.txt'
$server = Join-Path $root 'app\server\inventory\pc.mjs'
function Test-InventoryRunning {
    try {
        $reply = Invoke-RestMethod -Uri 'http://127.0.0.1:48731/health' -TimeoutSec 2
        return $reply.service -eq 'UpGPC Inventory'
    } catch { return $false }
}
if (-not (Test-InventoryRunning)) {
    $process = Start-Process -FilePath (Join-Path $root 'runtime\node.exe') -ArgumentList ('"' + $server + '"') -WindowStyle Hidden -WorkingDirectory $root -PassThru
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        Start-Sleep -Milliseconds 300
        if ($process.HasExited) { throw 'Inventory service stopped. Check availability of local ports 48731 and 48732 and the Windows account.' }
        if ((Test-Path -LiteralPath $sessionLink) -and (Test-InventoryRunning)) { break }
    }
}
if ($OpenDashboard) {
    $address = [IO.File]::ReadAllText($sessionLink)
    if ($address -notmatch '^http://127\.0\.0\.1:48731/#[A-Za-z0-9_-]{43}$') { throw 'Invalid dashboard address.' }
    Start-Process -FilePath $address
}
