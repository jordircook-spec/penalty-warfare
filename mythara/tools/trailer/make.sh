#!/usr/bin/env bash
# Makes the film, start to finish: promo/mythara-trailer-phone.mp4 and -pc.mp4.
#   npm run build && PYTHON=<python with bpy, numpy, scipy, opencv> tools/trailer/make.sh [work folder]
# Everything is kept in the work folder and only missing parts are made, so it can be stopped and started again.
#   art/film.py   film-sized pictures of the places, people and things, with how far away and which way every point is
#   prep.py       those pictures made ready for the camera          play.mjs   the game itself, filmed frame by frame
#   film.js       the film: shots, words, timing                    score.py   its music and sounds
#   render.mjs    the film into frames
set -euo pipefail
work=${1:-$PWD/.film}; here=tools/trailer; py=${PYTHON:-python3}; n=$(nproc)
mkdir -p "$work" promo docs/readme
[ -d "$work/saves" ] || npx tsx tools/saves.ts "$work/saves"
npx tsx $here/facts.ts "$work/facts.json"
for kind in cast tall wide arms; do for i in $(seq 0 $((n - 1))); do $py art/film.py "$work/art" $kind --part "$i/$n" & done; wait; done
$py $here/prep.py "$work/art" "$work/ready"
npx vite preview --port 4371 --strictPort --bypass-lock >/dev/null 2>&1 & server=$!
trap 'kill $server' EXIT
export URL_=http://localhost:4371/
for _ in $(seq 60); do curl -sf -o /dev/null "$URL_" && break; sleep .5; done
for f in phone pc; do for c in craft map plan fight mine away; do [ -d "$work/play/$f/$c" ] || echo "$f $work $c"; done; done | xargs -r -P "$n" -L1 node $here/play.mjs
[ -f "$work/score.wav" ] || $py $here/score.py "$work/score.wav"
for f in phone pc; do
  rm -f "$work/$f"-*.mp4
  for i in 0 1 2 3; do node $here/render.mjs $f "$work/ready" "$work" part "$i/4" & done; wait
  $here/join.sh $f "$work"
done
$py $here/poster.py 84.8
