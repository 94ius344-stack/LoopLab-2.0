# Copyright (c) 2026 Nour Mustafa. All rights reserved.
# Builds dist\LoopLab\ (LoopLab.exe with the whole app inside, README.txt, FONT-LICENCE.txt, manuals), dist\LoopLab-<version>.zip
# and the installer dist\LoopLab-Setup-<version>.exe (Setup.cs).
# Uses only what ships with Windows: PowerShell and the .NET Framework 4 C# compiler.
# -Dist <folder>: build there instead of dist\ (for a trial build that leaves the release folder alone).
param([string]$Dist)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$here = $PSScriptRoot; $proj = Split-Path $here -Parent
$dist = if ($Dist) { $Dist } else { Join-Path $proj "dist" }; $final = Join-Path $dist "LoopLab"
$stage = Join-Path ([IO.Path]::GetTempPath()) ("looplab-out-" + [guid]::NewGuid().ToString("N")); $out = Join-Path $stage "LoopLab"   # built here first: a running LoopLab.exe cannot spoil the build
$fw = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"; if (-not (Test-Path "$fw\csc.exe")) { $fw = "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319" }
if (-not (Test-Path "$fw\csc.exe")) { throw "C# compiler (.NET Framework 4) not found" }
$utf8 = New-Object Text.UTF8Encoding $false
$cs = [IO.File]::ReadAllText((Join-Path $here "LoopLab.cs"), $utf8)
$notice = [regex]::Match($cs, 'AssemblyCopyright\("([^"]+)"\)').Groups[1].Value
$version = [regex]::Match([IO.File]::ReadAllText((Join-Path $proj "src\ui\help.js"), $utf8), 'APP_VERSION = "([^"]+)"').Groups[1].Value
if (-not $notice -or -not $version) { throw "copyright notice or version not found" }

New-Item -ItemType Directory -Force $out | Out-Null
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("looplab-build-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $tmp | Out-Null
try {
  # the web app: only what the page loads, as one archive
  $mem = New-Object IO.MemoryStream; $zip = New-Object IO.Compression.ZipArchive($mem, [IO.Compression.ZipArchiveMode]::Create, $true)
  $files = @(Get-Item (Join-Path $proj "index.html")) + @("css", "src", "assets" | ForEach-Object { Get-ChildItem (Join-Path $proj $_) -Recurse -File })
  foreach ($f in $files) {
    $e = $zip.CreateEntry($f.FullName.Substring($proj.Length + 1).Replace("\", "/"), [IO.Compression.CompressionLevel]::Optimal)
    $s = $e.Open(); $b = [IO.File]::ReadAllBytes($f.FullName); $s.Write($b, 0, $b.Length); $s.Dispose()
  }
  $zip.Dispose(); $plain = $mem.ToArray()

  # encrypted with a key made from the copyright notice (see LoopLab.cs)
  $sha = [Security.Cryptography.SHA256]::Create(); $aes = [Security.Cryptography.Aes]::Create(); $aes.Key = $sha.ComputeHash($utf8.GetBytes($notice)); $aes.GenerateIV()
  $data = [byte[]]($aes.IV + $aes.CreateEncryptor().TransformFinalBlock($plain, 0, $plain.Length))
  [IO.File]::WriteAllBytes("$tmp\app.bin", $data)
  $hash = [BitConverter]::ToString($sha.ComputeHash($data)).Replace("-", "")
  [IO.File]::WriteAllText("$tmp\Payload.cs", "[assembly: System.Reflection.AssemblyInformationalVersion(`"$version`")]`nstatic partial class LoopLab { const string PayloadHash = `"$hash`"; }", $utf8)

  if (-not (Test-Path (Join-Path $here "LoopLab.ico"))) { & (Join-Path $here "make-icon.ps1") | Out-Null }
  & "$fw\csc.exe" /nologo /target:winexe /optimize+ /platform:anycpu /codepage:65001 "/win32icon:$(Join-Path $here 'LoopLab.ico')" "/out:$(Join-Path $out 'LoopLab.exe')" "/resource:$tmp\app.bin,app" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.dll (Join-Path $here "LoopLab.cs") (Join-Path $here "Brand.cs") "$tmp\Payload.cs"
  if ($LASTEXITCODE -ne 0) { throw "compile failed" }
} finally { Remove-Item $tmp -Recurse -Force }

Copy-Item (Join-Path $proj "assets\fonts\OFL.txt") (Join-Path $out "FONT-LICENCE.txt")
Get-ChildItem (Join-Path $proj "docs\manual") -Filter "LoopLab_Manual_*.pdf" -ErrorAction SilentlyContinue | Copy-Item -Destination $out   # user manuals (English, Arabic)
@"
LoopLab $version — Process Control Training & Simulation
$notice

TEST VERSION
        This copy is for testing. LoopLab is proprietary software. Please do not change it, remove the
        copyright notice, or pass it on without permission from Nour Mustafa.

Start:  Either install it: run LoopLab-Setup-$version.exe and press Install. It installs for your
        Windows user only (no administrator rights), adds LoopLab to the Start menu and, if you
        choose, the desktop. Remove it in Settings > Apps > Installed apps > LoopLab.
        Or use it without installing: extract the zip file first, then double-click LoopLab.exe.
        Windows may say "Windows protected your PC", because the program has no paid code-signing
        certificate. If you received it directly from Nour Mustafa: More info > Run anyway.

Needs:  Windows 10 or 11 with Microsoft Edge (built into Windows 11; Windows 10 gets it through
        Windows Update). No internet.
        LoopLab opens in its own Edge app window. It runs a small local server that only this
        computer can reach (127.0.0.1, ports 47815–47819) and stops when you close the window.

Help:   Press F1 in LoopLab.
        User manual: LoopLab_Manual_EN.pdf (English) and LoopLab_Manual_AR.pdf (Arabic).

Your saved sheets, exams, results, progress and settings are kept in:
        %LOCALAPPDATA%\LoopLab\EdgeProfile
Delete that folder to reset LoopLab completely.

LoopLab is a teaching simulator, not a design tool. Do not use its results for real plants.
The IBM Plex fonts inside LoopLab belong to IBM Corp. and have their own licence: FONT-LICENCE.txt.
"@ | Set-Content (Join-Path $out "README.txt") -Encoding utf8

New-Item -ItemType Directory -Force $dist | Out-Null
# the installer: Uninstall.exe (Setup.cs with no files inside), then LoopLab-Setup-<version>.exe with the folder's files and Uninstall.exe
$setup = Join-Path $stage "LoopLab-Setup-$version.exe"
[IO.File]::WriteAllText("$stage\SetupInfo.cs", "[assembly: System.Reflection.AssemblyInformationalVersion(`"$version`")]", $utf8)
$common = @("/nologo", "/target:winexe", "/optimize+", "/platform:anycpu", "/codepage:65001", "/win32icon:$(Join-Path $here 'LoopLab.ico')", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll")
$srcs = @((Join-Path $here "Setup.cs"), (Join-Path $here "Brand.cs"), "$stage\SetupInfo.cs")
& "$fw\csc.exe" @common "/out:$stage\Uninstall.exe" @srcs
if ($LASTEXITCODE -ne 0) { throw "compile failed (Uninstall.exe)" }
$res = @(Get-ChildItem $out -File | ForEach-Object { "/resource:$($_.FullName),f:$($_.Name)" }) + "/resource:$stage\Uninstall.exe,f:Uninstall.exe"
& "$fw\csc.exe" @common @res "/out:$setup" @srcs
if ($LASTEXITCODE -ne 0) { throw "compile failed (installer)" }
Copy-Item $setup $dist -Force

$z = Join-Path $dist "LoopLab-$version.zip"; if (Test-Path $z) { Remove-Item $z -Force }
[IO.Compression.ZipFile]::CreateFromDirectory($out, $z, [IO.Compression.CompressionLevel]::Optimal, $true)
New-Item -ItemType Directory -Force $final | Out-Null
try { Copy-Item (Join-Path $out "LoopLab.exe") $final -Force; $done = $true } catch { $done = $false }   # the exe first: the folder never holds a mixture
if ($done) { Copy-Item (Join-Path $out "*") $final -Force; "built $final ($($files.Count) app files inside LoopLab.exe)" }
else { Write-Warning "$final was not updated: LoopLab.exe is running. Close it and build again, or use the zip." }
Remove-Item $stage -Recurse -Force
$s = Join-Path $dist "LoopLab-Setup-$version.exe"; "built $s : $([Math]::Round((Get-Item $s).Length / 1KB)) KB, SHA-256 $((Get-FileHash $s).Hash)"
"built $z : $([Math]::Round((Get-Item $z).Length / 1KB)) KB, SHA-256 $((Get-FileHash $z).Hash)"
