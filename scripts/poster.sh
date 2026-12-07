#!/usr/bin/env bash
# Render print posters and social share cards from the running app with
# headless Chrome. Each is a page of the app (?poster=…), drawn by the same
# code as the map.
#
#   scripts/poster.sh [base-url] [city …]
#
# base-url defaults to the dev server (npm run dev, port 3010); cities default
# to every city in src/cities/index.ts. Writes public/posters/<city>-map.png,
# public/share/<city>.png, public/share/india.png and the Delhi closure sheet.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=${1:-http://localhost:3010}
shift || true
CITIES=("$@")
if [ ${#CITIES[@]} -eq 0 ]; then
  CITIES=($(grep -oE "^    id: '[a-z]+'" src/cities/index.ts | sed -E "s/.*'([a-z]+)'/\1/"))
fi
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
mkdir -p public/posters public/share

shot() { # page out width height scale
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor="$5" \
    --window-size="$3,$4" --virtual-time-budget=60000 --run-all-compositor-stages-before-draw \
    --screenshot="$2" "$BASE/?poster=$1" >/dev/null 2>&1
  echo "$2"
}

# CARDS_ONLY=1 skips the (slow) print posters.
for c in "${CITIES[@]}"; do
  [ -n "${CARDS_ONLY:-}" ] || shot "$c-map" "public/posters/$c-map.png" 3200 4525 1.5
  shot "$c-card" "public/share/$c.png" 1200 630 1
done
shot india-card public/share/india.png 1200 630 1
[ -n "${CARDS_ONLY:-}" ] || shot delhi-closures public/posters/delhi-closures.png 1386 2955 2
[ -n "${CARDS_ONLY:-}" ] || shot chennai-atlas public/posters/chennai-atlas.png 3200 4525 1.5
[ -n "${CARDS_ONLY:-}" ] || shot chennai-atlas-light public/posters/chennai-atlas-light.png 3200 4525 1.5
[ -n "${CARDS_ONLY:-}" ] || shot chennai-atlas-geo public/posters/chennai-atlas-geo.png 3200 4525 1.5
[ -n "${CARDS_ONLY:-}" ] || shot chennai-rail public/posters/chennai-rail.png 3200 4525 1.5
[ -n "${CARDS_ONLY:-}" ] || shot "india-grid&t=0" public/posters/india-grid.png 2400 2400 1
