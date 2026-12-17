param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'UpgradeGamingPCs\Inventory'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$desktop = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Inventory Sync.lnk'
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Upgrade Gaming PCs Inventory.lnk'
$launcher = Join-Path $root 'Launch.ps1'
$shell = New-Object -ComObject WScript.Shell
$windowsPowerShell = (Get-Process -Id $PID).Path
foreach ($link in @($desktop,$startup)) {
    if ((Test-Path -LiteralPath $link) -and -not $shell.CreateShortcut($link).Arguments.Contains($launcher)) {
        throw "Unrelated shortcut already exists at $link."
    }
}
$running = Join-Path $root 'data\pid.txt'
$runtime = Join-Path $root 'runtime\node.exe'
$entry = Join-Path $root 'app\server\inventory\pc.mjs'
if (-not $Uninstall) {
    $node = (Get-Command node.exe).Source
    if ((& $node -p 'process.versions.node.split(".")[0]') -ne '22') {
        if (-not (Test-Path -LiteralPath $runtime)) { throw 'Install Node 22 before running this script.' }
        $node = $runtime
    }
    foreach ($file in @('dist\admin\catalog.json','scripts\preview.mjs','node_modules\saxes\saxes.js','node_modules\xmlchars\xmlchars.js')) {
        if (-not (Test-Path -LiteralPath (Join-Path $project $file))) { throw 'Run npm ci and npm run build from project first.' }
    }
}
if (Test-Path -LiteralPath $running) {
    $savedId = [int][IO.File]::ReadAllText($running)
    $task = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$savedId"
    if ($task -and $task.ExecutablePath -eq $runtime -and $task.CommandLine.Contains($entry)) {
        Stop-Process -Id $savedId
        Wait-Process -Id $savedId -Timeout 10 -ErrorAction SilentlyContinue
    }
}
if ($Uninstall) {
    foreach ($link in @($desktop,$startup)) {
        if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
    }
    Write-Output "Inventory stopped. Startup and desktop shortcuts removed. Settings and files retained in $root."
    return
}
foreach ($dir in @('runtime','data','app\server\inventory','app\scripts','app\node_modules','app\dist')) {
    New-Item -ItemType Directory -Force -Path (Join-Path $root $dir) | Out-Null
}
$data = Join-Path $root 'data'
$account = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $data /inheritance:r /grant:r "*$($account):(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict access to inventory settings.' }
if ($node -ne $runtime) { Copy-Item -LiteralPath $node -Destination $runtime -Force }
foreach ($dep in @('saxes','xmlchars')) {
    Copy-Item -LiteralPath (Join-Path $project "node_modules\$dep") -Destination (Join-Path $root 'app\node_modules') -Recurse -Force
}
Copy-Item -LiteralPath (Join-Path $project 'scripts\preview.mjs') -Destination (Join-Path $root 'app\scripts') -Force
foreach ($asset in @('pc.mjs','ebay.mjs','ebay-auth.mjs','catalog.mjs','snapshot.mjs','sync.mjs','windows.mjs','dashboard.js','dashboard.html','dashboard.css')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $asset) -Destination (Join-Path $root 'app\server\inventory') -Force
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Launch.ps1') -Destination $launcher -Force
Get-ChildItem -LiteralPath (Join-Path $project 'dist') -Force | Copy-Item -Destination (Join-Path $root 'app\dist') -Recurse -Force
& $windowsPowerShell -NonInteractive -NoProfile -File $launcher
if ($LASTEXITCODE -ne 0) { throw 'The inventory server failed to start.' }
$health = Invoke-RestMethod 'http://127.0.0.1:48731/health' -TimeoutSec 5
if ($health.service -ne 'UpGPC Inventory') { throw 'Unexpected server on port 48731.' }
foreach ($link in @($desktop,$startup)) {
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $windowsPowerShell
    $shortcut.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $launcher + '"'
    if ($link -eq $desktop) { $shortcut.Arguments += ' -OpenDashboard' }
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = 'Upgrade Gaming PCs inventory server'
    $shortcut.IconLocation = (Join-Path $env:SystemRoot 'System32\shell32.dll') + ',15'
    $shortcut.Save()
}
Write-Output 'Inventory Sync is running on this PC. Open Inventory Sync on the desktop to manage it.'
