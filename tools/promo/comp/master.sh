#!/bin/bash
# master.sh in.wav out.wav: tame the peaks, bring it to about -14 LUFS (what social video sites play at), limit at -1 dBFS
set -e
IN="$1"; OUT="$2"; TMP="${OUT%.wav}_pre.wav"
ffmpeg -hide_banner -loglevel error -y -i "$IN" -af "alimiter=limit=0.75:attack=3:release=90:level=false" -c:a pcm_f32le "$TMP"
I=$(ffmpeg -hide_banner -i "$TMP" -af ebur128=framelog=quiet -f null - 2>&1 | awk '/I:/{v=$2} END{print v}')
G=$(python3 -c "print(round(-14.0 - ($I), 2))")
ffmpeg -hide_banner -loglevel error -y -i "$TMP" -af "volume=${G}dB,alimiter=limit=0.89:attack=2:release=60:level=false" -c:a pcm_s16le -ar 48000 "$OUT"
rm -f "$TMP"
echo "pre-limit loudness $I LUFS, gain $G dB"
ffmpeg -hide_banner -i "$OUT" -af "ebur128=framelog=quiet:peak=true" -f null - 2>&1 | grep -E "I:|Peak:" | tr -s ' '
