# Copyright (c) 2026 Nour Mustafa. All rights reserved.
# Builds the desktop folder:  dist\LoopLab\LoopLab.exe  +  dist\LoopLab\app\ (the web app)
# Uses only what ships with Windows: PowerShell and the .NET Framework 4 C# compiler.
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot; $proj = Split-Path $here -Parent
$out = Join-Path $proj "dist\LoopLab"; $app = Join-Path $out "app"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { $csc = "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe" }
if (-not (Test-Path $csc)) { throw "C# compiler (.NET Framework 4) not found" }

if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $app | Out-Null

# the web app: only what the page loads
Copy-Item (Join-Path $proj "index.html") $app
foreach ($d in "css", "src", "assets") { Copy-Item (Join-Path $proj $d) (Join-Path $app $d) -Recurse }

if (-not (Test-Path (Join-Path $here "LoopLab.ico"))) { & (Join-Path $here "make-icon.ps1") | Out-Null }
& $csc /nologo /target:winexe /optimize+ /platform:anycpu "/win32icon:$(Join-Path $here 'LoopLab.ico')" "/out:$(Join-Path $out 'LoopLab.exe')" /r:System.Windows.Forms.dll (Join-Path $here "LoopLab.cs")
if ($LASTEXITCODE -ne 0) { throw "compile failed" }

@"
LoopLab — Process Control Training & Simulation
© 2026 Nour Mustafa. All rights reserved.

Start:  double-click LoopLab.exe
        Keep LoopLab.exe and the app folder together. You can move the whole folder anywhere.

Needs:  Windows 10 or 11 with Microsoft Edge (built into Windows 11).
        LoopLab opens in its own Edge app window. It runs a small local server that only this
        computer can reach (127.0.0.1, ports 47815–47819) and stops when you close the window.

Your saved sheets, exams, results, progress and settings are kept in:
        %LOCALAPPDATA%\LoopLab\EdgeProfile
Delete that folder to reset LoopLab completely.
"@ | Set-Content (Join-Path $out "README.txt") -Encoding utf8

$n = (Get-ChildItem $out -Recurse -File | Measure-Object -Sum Length)
"built $out : $($n.Count) files, $([Math]::Round($n.Sum / 1KB)) KB"
