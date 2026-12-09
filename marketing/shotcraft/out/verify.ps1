param([ValidateSet("landscape","portrait")][string[]]$Formats=@("landscape","portrait"))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$toolchain='C:/Users/aliso/.codex/skills/video-shotcraft/workbench/node_modules/@remotion/compositor-win32-x64-msvc'
$project=(Resolve-Path marketing/shotcraft).Path
$out=Join-Path $project 'out'
foreach($format in $Formats){
  $video=Join-Path $out "sleigh-race-crazygames-$format.mp4"
  $probe = & "$toolchain/ffprobe.exe" -v error -show_entries 'stream=codec_type,codec_name,width,height,r_frame_rate:format=duration,size' -of json $video
  $meta = $probe | ConvertFrom-Json
  $w = if($format -eq 'landscape'){1920}else{1080}
  $h = if($format -eq 'landscape'){1080}else{1620}
  if($meta.streams.Count -ne 1 -or $meta.streams[0].codec_type -ne 'video' -or $meta.streams[0].codec_name -ne 'h264' -or $meta.streams[0].width -ne $w -or $meta.streams[0].height -ne $h -or $meta.streams[0].r_frame_rate -ne '30/1' -or [double]$meta.format.duration -lt 15 -or [double]$meta.format.duration -gt 20 -or [int64]$meta.format.size -gt 50000000){throw "Invalid $format MP4: $probe"}
  $probe
  $tw=if($format -eq 'landscape'){360}else{270}
  $th=[int][math]::Round($tw*$h/$w)
  $sheet=[Drawing.Bitmap]::new($tw*4,($th+21)*2)
  $g=[Drawing.Graphics]::FromImage($sheet)
  $g.Clear([Drawing.Color]::FromArgb(23,21,44))
  $font=[Drawing.Font]::new('Arial',10)
  $times=@('0','1.96','4.65','7.48','10.57','14.90','16.46','19.03')
  try{
    for($i=0;$i -lt $times.Count;$i++){
      $time=$times[$i]
      $still=Join-Path $out "Final-$format-$i.jpg"
      & "$toolchain/ffmpeg.exe" -loglevel error -y -ss $time -i $video -frames:v 1 $still
      if($LASTEXITCODE -ne 0){throw "Frame extraction failed: $format $time"}
      $img=[Drawing.Image]::FromFile($still)
      try{
        $x=($i%4)*$tw
        $y=[math]::Floor($i/4)*($th+21)
        $g.DrawImage($img,$x,$y,$tw,$th)
        $g.DrawString("$time s",$font,[Drawing.Brushes]::White,$x+7,$y+$th+4)
      } finally {$img.Dispose()}
    }
    $sheet.Save((Join-Path $out "Review-$format.jpg"),[Drawing.Imaging.ImageFormat]::Jpeg)
  } finally {$font.Dispose();$g.Dispose();$sheet.Dispose()}
  $opening = [Drawing.Bitmap]::new((Join-Path $out "Final-$format-0.jpg"))
  $cover = [Drawing.Bitmap]::new((Join-Path $project "public/cover-$format.png"))
  try {
    $sum=0.0; $samples=0
    for($row=0;$row -lt $h;$row+=23){
      for($col=0;$col -lt $w;$col+=23){
        $a=$opening.GetPixel($col,$row)
        $b=$cover.GetPixel([int][math]::Floor($col*$cover.Width/$w),[int][math]::Floor($row*$cover.Height/$h))
        $sum += [math]::Abs($a.R-$b.R)+[math]::Abs($a.G-$b.G)+[math]::Abs($a.B-$b.B)
        $samples+=3
      }
    }
    $mean=$sum / $samples
    if($mean -gt 8){throw "Opening cover mismatch in $format, RGB MAE $mean"}
    "Opening cover $format average RGB difference $([math]::Round($mean,2)) / 255"
  } finally {$opening.Dispose();$cover.Dispose()}
}

