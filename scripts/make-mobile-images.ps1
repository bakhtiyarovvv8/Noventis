# Делает уменьшенные копии public/img/*.jpg:
#   public/img/m/ — до 1280 px, качество 72 (телефоны)
#   public/img/d/ — до 2000 px, качество 78 (ПК)
#   public/img/bg/ — фон .test-bg: сначала до ~50 px, потом растягивается до 480 px (размытие «запечено» в файл), качество 70
# Оригиналы (до 3840 px) остаются на месте как запасной вариант.
# Запуск: powershell -ExecutionPolicy Bypass -File scripts\make-mobile-images.ps1 [-Only bg]
param([string]$Only = '')
Add-Type -AssemblyName System.Drawing
$src = Join-Path $PSScriptRoot '..\public\img'
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
# имя, длинная сторона, качество, длинная сторона перед растяжением (0 — без размытия)
foreach ($set in @(@('m', 1280, 72, 0), @('d', 2000, 78, 0), @('bg', 480, 70, 50))) {
  if ($Only -and $Only -ne $set[0]) { continue }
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
    if ($set[3] -gt 0) {
      # ступени размытия: ~50 px, затем 2x, 4x, потом итоговый размер; на каждой ступени WrapMode убирает светлую рамку
      $attr = New-Object System.Drawing.Imaging.ImageAttributes
      $attr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
      $k2 = $set[3] / [Math]::Max($img.Width, $img.Height)
      $cw = [Math]::Max(1, [int]($img.Width * $k2)); $ch = [Math]::Max(1, [int]($img.Height * $k2))
      $cur = $img; $curOwn = $false
      $steps = @(@($cw, $ch), @(($cw * 2), ($ch * 2)), @(($cw * 4), ($ch * 4)), @($w, $h))
      foreach ($st in $steps) {
        $nw = [Math]::Min($w, $st[0]); $nh = [Math]::Min($h, $st[1])
        $nb = New-Object System.Drawing.Bitmap($nw, $nh)
        $gn = [System.Drawing.Graphics]::FromImage($nb)
        $gn.InterpolationMode = 'HighQualityBicubic'
        $gn.PixelOffsetMode = 'HighQuality'
        $gn.DrawImage($cur, (New-Object System.Drawing.Rectangle(0, 0, $nw, $nh)), 0, 0, $cur.Width, $cur.Height, [System.Drawing.GraphicsUnit]::Pixel, $attr)
        $gn.Dispose()
        if ($curOwn) { $cur.Dispose() }
        $cur = $nb; $curOwn = $true
      }
      $g.DrawImage($cur, 0, 0, $w, $h)
      $cur.Dispose(); $attr.Dispose()
    } else {
      $g.DrawImage($img, 0, 0, $w, $h)
    }
    $out = Join-Path $dst $_.Name
    $bmp.Save($out, $codec, $ep)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose()
    '{0}/{1}: {2} KB -> {3} KB ({4}x{5})' -f $set[0], $_.Name, [int]($_.Length / 1KB), [int]((Get-Item $out).Length / 1KB), $w, $h
  }
}
