#!/bin/bash
set -e
SC=/tmp/claude-0/s/256556885447/scratchpad
OUT=${1:-$SC/out/Ressejling_promo.mp4}
mkdir -p $SC/final $SC/out
rm -f $SC/final/*.png
N=$(ls $SC/frames | wc -l)
for ((i=0;i<N;i++)); do
  f=$(printf "f_%05d.png" $i)
  if [ -f $SC/frames_b/$f ]; then ln -s $SC/frames_b/$f $SC/final/$f; else ln -s $SC/frames/$f $SC/final/$f; fi
done
# loudness normalisation (2-pass) to -14 LUFS / -1 dBTP
J=$(ffmpeg -hide_banner -i $SC/work/mix_raw.wav -af loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
MI=$(echo "$J" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['input_i'],d['input_tp'],d['input_lra'],d['input_thresh'],d['target_offset'])")
read II TP LRA TH OFF <<< "$MI"
ffmpeg -hide_banner -loglevel error -y -i $SC/work/mix_raw.wav -af "loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=$II:measured_TP=$TP:measured_LRA=$LRA:measured_thresh=$TH:offset=$OFF:linear=true,aresample=48000" -c:a pcm_s16le $SC/work/mix_norm.wav
ffmpeg -hide_banner -loglevel warning -stats -y -framerate 60 -i $SC/final/f_%05d.png -i $SC/work/mix_norm.wav \
  -map 0:v -map 1:a -vf "scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf 17 -profile:v high -level 4.2 -g 120 -bf 3 -x264-params "aq-mode=3" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 320k -ar 48000 -shortest -movflags +faststart \
  -metadata title="Рессейлинг — реклама игры" "$OUT"
ls -la "$OUT"
