# Делает уменьшенные копии public/img/*.jpg:
#   public/img/m/ — до 1280 px, качество 72 (телефоны)
#   public/img/d/ — до 2000 px, качество 78 (ПК)
# Оригиналы (до 3840 px) остаются на месте как запасной вариант.
# Запуск: powershell -ExecutionPolicy Bypass -File scripts\make-mobile-images.ps1
Add-Type -AssemblyName System.Drawing
$src = Join-Path $PSScriptRoot '..\public\img'
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
foreach ($set in @(@('m', 1280, 72), @('d', 2000, 78))) {
  $dst = Join-Path $src $set[0]
  New-Item -ItemType Directory -Force $dst | Out-Null
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$set[2])
  Get-ChildItem $src -Filter *.jpg | ForEach-Object {
    $img = [System.Drawing.Image]::FromFile($_.FullName)
    $k = [Math]::Min(1.0, $set[1] / [Math]::Max($img.Width, $img.Height))
    $w = [int]($img.Width * $k); $h = [int]($img.Height * $k)
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.DrawImage($img, 0, 0, $w, $h)
    $out = Join-Path $dst $_.Name
    $bmp.Save($out, $codec, $ep)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose()
    '{0}/{1}: {2} KB -> {3} KB ({4}x{5})' -f $set[0], $_.Name, [int]($_.Length / 1KB), [int]((Get-Item $out).Length / 1KB), $w, $h
  }
}
