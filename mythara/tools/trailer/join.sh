#!/usr/bin/env bash
# The rendered parts and the score, joined: join.sh <phone|pc> <work folder>
set -euo pipefail
shape=$1; work=$2; out=promo/mythara-trailer-$shape.mp4; mkdir -p promo docs/readme
for f in "$work/$shape"-[0-9]*.mp4; do echo "file '$f'"; done > "$work/$shape.txt"
# loud enough for a phone's speaker, with nothing over the limit
ffmpeg -y -loglevel error -f concat -safe 0 -i "$work/$shape.txt" -i "$work/score.wav" -map 0:v -map 1:a -c:v libx264 -preset slow -crf "${CRF:-21}" -maxrate 4200k -bufsize 9M -pix_fmt yuv420p \
  -af "loudnorm=I=-14:TP=-1.2:LRA=11,aresample=44100" -c:a aac -b:a 192k -movflags +faststart -shortest "$out"
ffmpeg -y -loglevel error -ss "${POSTER:-86.8}" -i "$out" -frames:v 1 -vf "scale=$([ "$shape" = phone ] && echo 540 || echo 1280):-2" -q:v 3 "$work/$shape-poster.jpg"
ls -la "$out"; ffprobe -v error -show_entries stream=codec_name,width,height,duration -of csv=p=0 "$out"
