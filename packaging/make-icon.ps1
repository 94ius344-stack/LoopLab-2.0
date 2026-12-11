# Copyright (c) 2026 Nour Mustafa. All rights reserved.
# Draws the LoopLab icon (dark tile, two instrument bubbles, the second in the app blue: the "oo" of the LoopLab logo, see brand/)
# and writes a multi-size .ico with PNG images inside. Sizes under 48 px drop the dashed signal line
# and use a thicker ring, as brand/looplab-icon-small.svg does.
param([string]$Out = "$PSScriptRoot\LoopLab.ico")
Add-Type -AssemblyName System.Drawing
function Draw-Icon([int]$s) {
  $b = New-Object System.Drawing.Bitmap $s, $s
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'; $g.Clear([System.Drawing.Color]::Transparent)
  $k = $s / 96.0
  # rounded tile, corner radius 22 of 96
  $r = 22 * $k; $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2; $w = $s - 1
  $p.AddArc(0, 0, $d, $d, 180, 90); $p.AddArc($w - $d, 0, $d, $d, 270, 90); $p.AddArc($w - $d, $w - $d, $d, $d, 0, 90); $p.AddArc(0, $w - $d, $d, $d, 90, 90); $p.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 20, 25, 32))), $p)
  $white = [System.Drawing.Color]::FromArgb(255, 228, 234, 241)
  $blue = [System.Drawing.Color]::FromArgb(255, 76, 158, 255)   # app blue, dark theme
  $small = $s -lt 48
  if ($small) { $sc = 0.5; $sw = 16 } else { $sc = 0.52; $sw = 10 }
  # logo units: rings at x 85 and 165, y 72, radius 23; the pair is centred on (125, 72)
  $R = 23 * $sc * $k; $pw = $sw * $sc * $k; $cy = 48 * $k
  foreach ($c in @(@(85, $white), @(165, $blue))) {
    $cx = (48 + ($c[0] - 125) * $sc) * $k
    $pen = New-Object System.Drawing.Pen $c[1], ([float]$pw)
    $g.DrawEllipse($pen, [float]($cx - $R), [float]($cy - $R), [float](2 * $R), [float](2 * $R))
  }
  if (-not $small) {
    $pen = New-Object System.Drawing.Pen $blue, ([float]($pw / 2))
    $pen.DashPattern = [float[]]@(1.2, 0.8)   # 6 on, 4 off, in units of the pen width (5 logo units)
    $x0 = (48 - 8 * $sc) * $k; $x1 = (48 + 8 * $sc) * $k
    $g.DrawLine($pen, [float]$x0, [float]$cy, [float]$x1, [float]$cy)
  }
  $g.Dispose(); $ms = New-Object System.IO.MemoryStream; $b.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  return ,$ms.ToArray()
}
$sizes = 256, 64, 48, 32, 16
$imgs = foreach ($s in $sizes) { ,(Draw-Icon $s) }
$fs = [System.IO.File]::Create($Out); $bw = New-Object System.IO.BinaryWriter $fs
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$off = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]; $len = $imgs[$i].Length
  $bw.Write([byte]($s % 256)); $bw.Write([byte]($s % 256)); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$len); $bw.Write([uint32]$off); $off += $len
}
foreach ($im in $imgs) { $bw.Write([byte[]]$im) }
$bw.Close()
# also a PNG for the page favicon
[System.IO.File]::WriteAllBytes("$PSScriptRoot\icon-64.png", [byte[]]$imgs[1])
"icon written: $Out"
