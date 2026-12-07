#!/usr/bin/env bash
# Street basemap layer for the India grid: each city's MTC v2-style basemap,
# framed exactly as its cell is at the geography end of the morph, rendered one
# city per page load (browsers cap live WebGL maps), then combined.
#
#   scripts/grid_tiles.sh [base-url]      → public/posters/india-grid-tiles.png
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=${1:-http://localhost:3010}
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
CITIES=($(grep -oE "^    id: '[a-z]+'" src/cities/index.ts | sed -E "s/.*'([a-z]+)'/\1/"))
i=0
for c in "${CITIES[@]}"; do
  # waits for MapLibre to report every visible tile drawn
  node scripts/cdp_shot.mjs "$BASE/posters/india-grid/?tiles=$c" "$W/$c.png" 2400 2400 1 "window.__basemapIdle >= 1" 800
  i=$((i + 1)); echo "  $i/${#CITIES[@]} $c"
done
wait
# every render is blank except its own cell, so the darkest pixel wins
python3 - "$W" public/posters/india-grid-tiles.png <<'PY'
import sys, glob
from PIL import Image, ImageChops
files = sorted(glob.glob(sys.argv[1] + '/*.png'))
out = Image.open(files[0]).convert('RGB')
for f in files[1:]:
    out = ImageChops.darker(out, Image.open(f).convert('RGB'))
out.save(sys.argv[2], optimize=True)
print(sys.argv[2], len(files), 'cities')
PY
