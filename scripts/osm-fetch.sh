#!/usr/bin/env bash
# Fetch metro/rail station nodes (open + under construction) for a bounding box
# from OpenStreetMap via Overpass. Output: raw Overpass JSON.
# Usage: scripts/osm-fetch.sh <south> <west> <north> <east> <out.json>
# Data © OpenStreetMap contributors, ODbL.
set -euo pipefail
S=$1 W=$2 N=$3 E=$4 OUT=$5
B="($S,$W,$N,$E)"
Q="[out:json][timeout:90];(
node[\"railway\"=\"station\"]$B;
node[\"railway\"=\"halt\"]$B;
node[\"construction:railway\"=\"station\"]$B;
node[\"railway\"=\"construction\"][\"construction\"=\"station\"]$B;
node[\"railway\"=\"proposed\"][\"proposed\"=\"station\"]$B;
node[\"proposed:railway\"=\"station\"]$B;
node[\"public_transport\"=\"station\"][\"subway\"=\"yes\"]$B;
node[\"public_transport\"=\"station\"][\"train\"=\"yes\"]$B;
);out body;"
UA='india-metro-map-dev/0.2 (offline transit map build script)'
for M in https://overpass-api.de/api/interpreter \
         https://maps.mail.ru/osm/tools/overpass/api/interpreter \
         https://overpass.kumi.systems/api/interpreter; do
  if curl -sf -m 120 -A "$UA" -X POST "$M" --data-urlencode "data=$Q" -o "$OUT.tmp" \
     && head -c 1 "$OUT.tmp" | grep -q '{'; then
    mv "$OUT.tmp" "$OUT"; echo "ok via $M"; exit 0
  fi
  echo "mirror failed: $M" >&2
done
rm -f "$OUT.tmp"; exit 1
