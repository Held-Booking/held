Add-Type -AssemblyName System.Drawing

$outDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$outPath = Join-Path $outDir "cover-1824x176.png"

$w = 1824
$h = 176
$bmp = New-Object System.Drawing.Bitmap $w, $h
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$gfx.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$gfx.Clear([System.Drawing.ColorTranslator]::FromHtml("#FCFBF8"))

$navyBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#071A31"))
$signalBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#0B63F6"))
$dotBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#9AA3B2"))

$style = [System.Drawing.FontStyle]::Bold
$unit = [System.Drawing.GraphicsUnit]::Pixel
$font = [System.Drawing.Font]::new("Segoe UI", 78, $style, $unit)

$word = "Held"
$wordSize = $gfx.MeasureString($word, $font)
$left = 72
$wordY = [single](($h - $wordSize.Height) / 2)
$gfx.DrawString($word, $font, $navyBrush, $left, $wordY)

$periodR = 8.5
$periodX = $left + $wordSize.Width - 10
$periodY = $wordY + ($wordSize.Height * 0.64)
$gfx.FillEllipse(
  $signalBrush,
  [single]($periodX - $periodR),
  [single]($periodY - $periodR),
  [single]($periodR * 2),
  [single]($periodR * 2)
)

$xs = @(10.2528, 14.9344, 19.616, 26.0, 32.384, 37.0656, 41.7472)
$scale = 8.2
$markW = 52.0 * $scale
$ox = $w - 80 - $markW
$oy = ($h - (14.0 * $scale)) / 2.0
for ($i = 0; $i -lt 7; $i++) {
  $r = if ($i -eq 3) { 3.08 * $scale } else { 1.52 * $scale }
  $cx = $ox + ($xs[$i] * $scale)
  $py = $oy + (7.0 * $scale)
  $brush = if ($i -eq 3) { $signalBrush } else { $dotBrush }
  $gfx.FillEllipse(
    $brush,
    [single]($cx - $r),
    [single]($py - $r),
    [single]($r * 2),
    [single]($r * 2)
  )
}

$bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$gfx.Dispose()
$bmp.Dispose()
$font.Dispose()
$navyBrush.Dispose()
$signalBrush.Dispose()
$dotBrush.Dispose()

$check = [System.Drawing.Image]::FromFile($outPath)
$bytes = (Get-Item $outPath).Length
"{0} {1}x{2} {3} bytes" -f (Split-Path $outPath -Leaf), $check.Width, $check.Height, $bytes
$check.Dispose()
