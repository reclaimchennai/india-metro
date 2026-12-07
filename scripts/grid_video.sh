#!/usr/bin/env bash
# Record the all-India schematic ⇄ geography grid as a looping video.
#
#   scripts/grid_video.sh [base-url] [out.mp4] [loops]
#
# Each distinct morph value is rendered once by headless Chrome
# (/posters/india-grid/?t=…), then holds and the return trip reuse frames;
# ffmpeg stitches 30 fps H.264 at 1080×1080. Needs `npm run dev` (port 3010).
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=${1:-http://localhost:3010}
OUT=${2:-public/posters/india-grid.mp4}
LOOPS=${3:-3}
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
FPS=30 HOLD=48 MOVE=57          # 1.6 s hold, 1.9 s glide (matches the page's loop)
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT

# eased morph values for the glide (cubic in-out), one file per distinct frame
python3 - "$MOVE" > "$W/ts.txt" <<'PY'
import sys
n = int(sys.argv[1])
e = lambda u: 4*u*u*u if u < 0.5 else 1 - (-2*u + 2)**3 / 2
for i in range(n + 1): print(f"{e(i / n):.4f}")
PY
render() { # index t
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=0.45 \
    --window-size=2400,2400 --virtual-time-budget=20000 \
    --screenshot="$W/u$1.png" "$BASE/posters/india-grid/?t=$2" >/dev/null 2>&1
}
i=0; while read -r t; do render "$i" "$t" & i=$((i + 1)); (( i % 4 == 0 )) && wait; done < "$W/ts.txt"; wait
N=$(wc -l < "$W/ts.txt" | tr -d ' ')

# sequence: hold schematic, glide out, hold geography, glide back
k=0; emit() { cp "$W/u$1.png" "$W/f$(printf %05d "$k").png"; k=$((k + 1)); }
for _ in $(seq "$LOOPS"); do
  for _ in $(seq "$HOLD"); do emit 0; done
  for j in $(seq 0 $((N - 1))); do emit "$j"; done
  for _ in $(seq "$HOLD"); do emit $((N - 1)); done
  for j in $(seq $((N - 1)) -1 0); do emit "$j"; done
done
ffmpeg -loglevel error -y -framerate "$FPS" -i "$W/f%05d.png" -vf "scale=1080:1080:flags=lanczos,format=yuv420p" \
  -c:v libx264 -preset slow -crf 20 -movflags +faststart "$OUT"
echo "$OUT ($k frames)"
