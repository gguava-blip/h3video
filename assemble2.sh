#!/usr/bin/env bash
set -euo pipefail
cd /home/guava/Projects/h3video

ffmpeg -hide_banner -v warning -y \
  -i shotA.mp4 -i shot3.mp4 -i vo.mp3 \
  -f lavfi -i "aevalsrc=0.05*sin(2*PI*130.81*t)+0.04*sin(2*PI*196*t)+0.03*sin(2*PI*261.63*t)+0.015*sin(2*PI*392*t):s=48000:d=10" \
  -filter_complex "$(cat graph2.txt)" \
  -map "[vout]" -map "[aout]" -t 10 \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -ar 48000 \
  -movflags +faststart \
  liangtang_ad_10s.mp4

ffprobe -v error -show_entries format=duration,size,bit_rate -show_entries stream=codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 liangtang_ad_10s.mp4
