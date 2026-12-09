# Copyright (c) 2026 Nour Mustafa. All rights reserved.
# Draws the LoopLab icon (dark tile, blue control loop: ring with an arrow head and a set-point dot)
# and writes a multi-size .ico with PNG images inside.
param([string]$Out = "$PSScriptRoot\LoopLab.ico")
Add-Type -AssemblyName System.Drawing
function Draw-Icon([int]$s) {
  $b = New-Object System.Drawing.Bitmap $s, $s
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'; $g.Clear([System.Drawing.Color]::Transparent)
  $r = [Math]::Max(2, $s * 0.2); $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2; $w = $s - 1
  $p.AddArc(0, 0, $d, $d, 180, 90); $p.AddArc($w - $d, 0, $d, $d, 270, 90); $p.AddArc($w - $d, $w - $d, $d, $d, 0, 90); $p.AddArc(0, $w - $d, $d, $d, 90, 90); $p.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 17, 22, 29))), $p)
  $blue = [System.Drawing.Color]::FromArgb(255, 56, 139, 253)
  $pen = New-Object System.Drawing.Pen $blue, ([Math]::Max(1.5, $s * 0.09))
  $m = $s * 0.24; $e = $s - 2 * $m
  $g.DrawArc($pen, $m, $m, $e, $e, -60, 300)
  # arrow head at the end of the arc (angle -60 deg, travelling clockwise)
  $cx = $s / 2; $cy = $s / 2; $R = $e / 2; $a = -60 * [Math]::PI / 180
  $tx = $cx + $R * [Math]::Cos($a); $ty = $cy + $R * [Math]::Sin($a); $h = $s * 0.16
  $pts = @(
    (New-Object System.Drawing.PointF ([float]($tx + $h * 0.9)), ([float]($ty - $h * 0.1))),
    (New-Object System.Drawing.PointF ([float]($tx - $h * 0.5)), ([float]($ty - $h * 0.7))),
    (New-Object System.Drawing.PointF ([float]($tx - $h * 0.2)), ([float]($ty + $h * 0.8))))
  $g.FillPolygon((New-Object System.Drawing.SolidBrush $blue), [System.Drawing.PointF[]]$pts)
  $dot = $s * 0.14
  $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 230, 237, 243))), $cx - $dot / 2, $cy - $dot / 2, $dot, $dot)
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
