#!/usr/bin/env bash
# Films the trailer from the real game and joins it with its music: promo/mythara-trailer-phone.mp4 (vertical) or -pc.mp4 (horizontal)
# From this folder's project root, after npm run build:  tools/trailer/make.sh [vertical|horizontal]
set -euo pipefail
shape=${1:-vertical}; work=${WORK:-$(mktemp -d)}; here=tools/trailer; name=mythara-trailer-$([ "$shape" = vertical ] && echo phone || echo pc)
mkdir -p "$work" promo
[ -d "$work/saves" ] || npx tsx tools/saves.ts "$work/saves"
npx vite preview --port 4371 --strictPort --bypass-lock >/dev/null 2>&1 & server=$!
trap 'kill $server' EXIT
export URL_=http://localhost:4371/
for _ in $(seq 60); do curl -sf -o /dev/null "$URL_" && break; sleep .5; done
scenes=(a b c d e f l g h)
printf '%s\n' "${scenes[@]}" | xargs -P 4 -I{} node $here/capture.mjs "$shape" "$work" {}
# cross-fade each scene into the next
in=(); graph=""; prev="0:v"; at=0; n=0
for s in "${scenes[@]}"; do
  f="$work/clips/$shape-$s.mp4"; in+=(-i "$f"); d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  if [ $n -gt 0 ]; then graph+="[$prev][$n:v]xfade=transition=fade:duration=0.4:offset=$(echo "$at-0.4" | bc)[x$n];"; prev="x$n"; at=$(echo "$at+$d-0.4" | bc); else at=$d; fi
  n=$((n + 1))
done
python3 $here/music.py "$at" "$work/music.wav"
ffmpeg -y -loglevel error "${in[@]}" -i "$work/music.wav" -filter_complex "${graph}[$prev]fade=t=in:d=0.5,fade=t=out:st=$(echo "$at-0.7" | bc):d=0.7,format=yuv420p[v]" -map "[v]" -map "$n:a" -c:v libx264 -crf 20 -preset medium -c:a aac -b:a 160k -movflags +faststart -t "$at" "promo/$name.mp4"
echo "promo/$name.mp4, ${at}s"
