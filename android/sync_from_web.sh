#!/usr/bin/env bash
# Rebuild the app's offline data from the web app (repo root): map bundles (every city, level, language) and the
# route engine. Needs the web app's dev server or `npx vite preview` running at $BASE.
#   BASE=http://localhost:3010 ./sync_from_web.sh [city …]
set -euo pipefail
WEB=${WEB:-$(cd "$(dirname "$0")/.." && pwd)}
BASE=${BASE:-http://localhost:3010}
OUT="$(cd "$(dirname "$0")" && pwd)/app/src/main/assets"
(cd "$WEB" && node scripts/app_bundle.mjs "$BASE" "$OUT/bundles" "$@")
(cd "$WEB" && npx vite build --config vite.engine.config.ts >/dev/null && mkdir -p "$OUT/engine" && cp dist-engine/engine.js "$OUT/engine/engine.js")
(cd "$WEB" && npx tsx scripts/android_export.ts "$OUT/..")
echo "synced into $OUT"
