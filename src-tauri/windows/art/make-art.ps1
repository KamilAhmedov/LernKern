# Renders the app icon from icon.html with Edge (headless):
#   .\icon-1024.png    source for `npx tauri icon src-tauri\windows\art\icon-1024.png`
# (The setup window is part of the app since v0.24: src/setup, setup.html.)
# Run:  powershell -ExecutionPolicy Bypass -File src-tauri\windows\art\make-art.ps1
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw "Microsoft Edge not found" }
$tmp = Join-Path $env:TEMP "lernkern-art"
New-Item -ItemType Directory -Force $tmp | Out-Null
$png = Join-Path $here "icon-1024.png"
$url = "file:///" + ((Join-Path $here "icon.html") -replace '\\', '/')
$args = @("--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1",
          "--user-data-dir=$tmp\profile", "--window-size=1024,1024", "--screenshot=$png", "--default-background-color=00000000", $url)
if (Test-Path $png) { Remove-Item $png }
$p = Start-Process -FilePath $edge -ArgumentList $args -PassThru -WindowStyle Hidden
$p.WaitForExit(30000) | Out-Null
for ($i = 0; $i -lt 50 -and -not (Test-Path $png); $i++) { Start-Sleep -Milliseconds 100 }
if (-not (Test-Path $png)) { throw "render failed: icon.html" }
Write-Output "  icon-1024.png  1024x1024"
