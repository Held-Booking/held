Add-Type -AssemblyName System.Drawing

function Write-HeldIcon {
  param(
    [string]$FilePath,
    [int]$Size,
    [string]$BgHex,
    [string]$DotHex,
    [string]$SignalHex
  )
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $gfx = [System.Drawing.Graphics]::FromImage($bmp)
  $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $gfx.Clear([System.Drawing.ColorTranslator]::FromHtml($BgHex))

  $pad = $Size * 0.18
  $usable = $Size - (2 * $pad)
  $scale = $usable / 52.0
  $markH = 14.0 * $scale
  $ox = $pad
  $oy = ($Size - $markH) / 2.0

  # WeekMark OPEN_X in viewBox units (same as src/components/brand/WeekMark.tsx)
  $xs = @(10.2528, 14.9344, 19.616, 26.0, 32.384, 37.0656, 41.7472)
  $cy = 7.0
  $dotBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($DotHex))
  $signalBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($SignalHex))

  for ($i = 0; $i -lt 7; $i++) {
    $r = if ($i -eq 3) { 3.08 * $scale } else { 1.52 * $scale }
    $cx = $ox + ($xs[$i] * $scale)
    $py = $oy + ($cy * $scale)
    $brush = if ($i -eq 3) { $signalBrush } else { $dotBrush }
    $gfx.FillEllipse($brush, [float]($cx - $r), [float]($py - $r), [float]($r * 2), [float]($r * 2))
  }

  $bmp.Save($FilePath, [System.Drawing.Imaging.ImageFormat]::Png)
  $gfx.Dispose()
  $bmp.Dispose()
  $dotBrush.Dispose()
  $signalBrush.Dispose()
}

function Fit-ZoomGallery {
  param([string]$SrcPath, [string]$OutPath)
  $srcImg = [System.Drawing.Image]::FromFile($SrcPath)
  $targetW = 1200
  $targetH = 780
  $targetRatio = $targetW / [double]$targetH
  $srcRatio = $srcImg.Width / [double]$srcImg.Height
  if ($srcRatio -gt $targetRatio) {
    $cropH = $srcImg.Height
    $cropW = [int]($cropH * $targetRatio)
    $cropX = [int](($srcImg.Width - $cropW) / 2)
    $cropY = 0
  } else {
    $cropW = $srcImg.Width
    $cropH = [int]($cropW / $targetRatio)
    $cropX = 0
    $cropY = [int](($srcImg.Height - $cropH) / 2)
  }
  $cropRect = New-Object System.Drawing.Rectangle $cropX, $cropY, $cropW, $cropH
  $outBmp = New-Object System.Drawing.Bitmap $targetW, $targetH
  $gfx = [System.Drawing.Graphics]::FromImage($outBmp)
  $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $gfx.DrawImage($srcImg, (New-Object System.Drawing.Rectangle 0, 0, $targetW, $targetH), $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
  $outBmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $gfx.Dispose()
  $outBmp.Dispose()
  $srcImg.Dispose()
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$assets = "C:\Users\i4599\.cursor\projects\c-Users-i4599-OneDrive-Desktop-held\assets"

Write-HeldIcon -FilePath "$here\icon-light-160.png" -Size 160 -BgHex "#FCFBF8" -DotHex "#9AA3B2" -SignalHex "#0B63F6"
Write-HeldIcon -FilePath "$here\icon-dark-160.png" -Size 160 -BgHex "#071A31" -DotHex "#9AA3B2" -SignalHex "#0B63F6"
Write-HeldIcon -FilePath "$here\icon-light-1024.png" -Size 1024 -BgHex "#FCFBF8" -DotHex "#9AA3B2" -SignalHex "#0B63F6"
Write-HeldIcon -FilePath "$here\icon-dark-1024.png" -Size 1024 -BgHex "#071A31" -DotHex "#9AA3B2" -SignalHex "#0B63F6"

Fit-ZoomGallery -SrcPath "$assets\held-zoom-gallery-lockup.png" -OutPath "$here\gallery-1-lockup-1200x780.png"
Fit-ZoomGallery -SrcPath "$assets\held-zoom-gallery-flow.png" -OutPath "$here\gallery-2-flow-1200x780.png"
Fit-ZoomGallery -SrcPath "$assets\held-zoom-gallery-settings.png" -OutPath "$here\gallery-3-settings-1200x780.png"

Get-ChildItem $here -Filter *.png | ForEach-Object {
  $img = [System.Drawing.Image]::FromFile($_.FullName)
  "{0}`t{1}x{2}`t{3:N0} bytes" -f $_.Name, $img.Width, $img.Height, $_.Length
  $img.Dispose()
}
