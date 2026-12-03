# Crops the 3x5 white-hot operator sheet into 15 portraits (5 classes x 3 variants).
# Usage: powershell -File tools\crop-operator-portraits.ps1 <sheet.png> <outDir>
param([string]$Sheet, [string]$OutDir)
Add-Type -AssemblyName System.Drawing

$img = [System.Drawing.Bitmap]::FromFile($Sheet)
New-Item -ItemType Directory -Force $OutDir | Out-Null

# Panel bounds measured from the dark separator lines of the 1376x768 sheet
$cols = @(@(0, 454), @(461, 913), @(920, 1375))
$rows = @(@(0, 155), @(160, 310), @(315, 463), @(469, 616), @(621, 767))
$classes = @('RECRUIT', 'RIFLEMAN', 'MARKSMAN', 'GUNNER', 'BREACHER')
# scale to the actual sheet size in case it was exported at another resolution
$sx = $img.Width / 1376.0; $sy = $img.Height / 768.0

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 90L

for ($r = 0; $r -lt 5; $r++) {
  for ($c = 0; $c -lt 3; $c++) {
    $x0 = [int](($cols[$c][0] + 40) * $sx); $x1 = [int](($cols[$c][1] - 40) * $sx)
    $y0 = [int](($rows[$r][0] + 2) * $sy);  $y1 = [int](($rows[$r][1] - 22) * $sy)
    $w = $x1 - $x0; $h = $y1 - $y0
    $crop = $img.Clone((New-Object System.Drawing.Rectangle $x0, $y0, $w, $h), $img.PixelFormat)
    # Paint out the burnt-in label boxes (top-left unit name, top-right code) with the background just below them
    $labelH = [int](30 * $sy)
    $leftW = [int](100 * $sx); $rightStart = $w - [int](60 * $sx)
    foreach ($range in @(@(0, $leftW), @($rightStart, $w))) {
      for ($x = [Math]::Max(0, $range[0]); $x -lt [Math]::Min($w, $range[1]); $x++) {
        $fill = $crop.GetPixel($x, [Math]::Min($h - 1, $labelH + 2))
        for ($y = 0; $y -lt $labelH; $y++) { $crop.SetPixel($x, $y, $fill) }
      }
    }
    # 2x upscale with bicubic so it stays crisp in the roster / inspector
    $out = New-Object System.Drawing.Bitmap ($w * 2), ($h * 2)
    $g = [System.Drawing.Graphics]::FromImage($out)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($crop, 0, 0, $w * 2, $h * 2)
    $g.Dispose()
    $path = Join-Path $OutDir ("{0}-{1}.jpg" -f $classes[$r], ($c + 1))
    $out.Save($path, $jpeg, $ep)
    $out.Dispose(); $crop.Dispose()
    Write-Output "$path ${w}x${h}"
  }
}
$img.Dispose()
