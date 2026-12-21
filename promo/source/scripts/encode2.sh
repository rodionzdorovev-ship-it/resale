#!/bin/bash
set -e
SC=/tmp/claude-0/s/256556885447/scratchpad
OUT=$SC/out/Ressejling_reklama_1080x1920_60fps.mp4
cd $SC/work
COMMON="-framerate 60 -i $SC/final/f_%05d.png"
VF="scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p"
X="-c:v libx264 -preset slow -b:v 12500k -maxrate 20000k -bufsize 30000k -profile:v high -level 4.2 -g 120 -bf 3 -x264-params aq-mode=3 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
ffmpeg -hide_banner -loglevel error -y $COMMON -vf "$VF" $X -pass 1 -passlogfile $SC/work/x264pass -an -f mp4 /dev/null
ffmpeg -hide_banner -loglevel error -y $COMMON -i $SC/work/mix_norm.wav -map 0:v -map 1:a -vf "$VF" $X -pass 2 -passlogfile $SC/work/x264pass \
  -c:a aac -b:a 320k -ar 48000 -shortest -movflags +faststart -metadata title="Рессейлинг — реклама игры" $OUT
ls -la $OUT
