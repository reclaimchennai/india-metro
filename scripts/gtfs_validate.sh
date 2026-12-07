#!/usr/bin/env bash
# MobilityData gtfs-validator over exported feeds, with a one-line summary per feed.
#   scripts/gtfs_validate.sh EXPORT_DIR [city ...]      reads EXPORT_DIR/<city>/ ; reports go to EXPORT_DIR/validation/<city>/
# Needs a Java 17+ runtime and the validator's CLI jar: GTFS_VALIDATOR_JAR, else ~/Desktop/projects/India_GTFS/build/gtfs-validator-*-cli.jar.
# Exit status 1 when any feed has an ERROR notice.
set -euo pipefail
OUT=$1; shift
JAR=${GTFS_VALIDATOR_JAR:-$(ls "$HOME"/Desktop/projects/India_GTFS/build/gtfs-validator-*-cli.jar 2>/dev/null | tail -1)}
JAVA=${JAVA:-$(ls /opt/homebrew/opt/openjdk@17/bin/java /opt/homebrew/opt/openjdk/bin/java 2>/dev/null | head -1)}
[ -f "$JAR" ] || { echo "no validator jar (set GTFS_VALIDATOR_JAR)" >&2; exit 2; }
[ -x "${JAVA:-}" ] || JAVA=java
CITIES=("$@")
if [ ${#CITIES[@]} -eq 0 ]; then for d in "$OUT"/*/; do c=$(basename "$d"); [ -f "$d/agency.txt" ] && CITIES+=("$c"); done; fi
bad=0
for c in "${CITIES[@]}"; do
  rep="$OUT/validation/$c"; mkdir -p "$rep"
  "$JAVA" -jar "$JAR" -i "$OUT/$c" -o "$rep" -c in --skip_validator_update >"$rep/run.log" 2>&1 || true
  python3 -I - "$rep/report.json" "$c" <<'PY' || bad=1
import collections, json, sys
try:
    r = json.load(open(sys.argv[1]))
except OSError:
    print(f'{sys.argv[2]}: validator wrote no report (see run.log)'); sys.exit(1)
n = collections.defaultdict(list)
for x in r['notices']:
    n[x['severity']].append(f"{x['code']} x{x['totalNotices']}")
print(f"{sys.argv[2]}: {len(n['ERROR'])} error codes, {len(n['WARNING'])} warning codes"
      + (f" | ERRORS: {', '.join(n['ERROR'])}" if n['ERROR'] else '')
      + (f" | warnings: {', '.join(n['WARNING'])}" if n['WARNING'] else '')
      + (f" | info: {', '.join(n['INFO'])}" if n['INFO'] else ''))
sys.exit(1 if n['ERROR'] else 0)
PY
done
exit $bad
