#!/usr/bin/env bash
# Build and ship India Metro to raw, then (re)start its containers.
#   ./deploy.sh               build + ship + restart
#   SITE_ONLY=1 ./deploy.sh   build + ship the web app only: no scripts, no builder data, no containers touched
# One-time wiring of the public host is described in ARCHITECTURE.md.
set -euo pipefail
REPO="$(cd "$(dirname "$0")" && pwd)"
# What is not in git belongs to the main checkout, whichever worktree deploys: the record of what the
# server already holds (.deploy/) and the builder's map tiles (builder-data/). A worktree has neither,
# and mirroring its near-empty builder-data would delete the tiles on the server.
MAIN="$(dirname "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)")"
HOST="${DEPLOY_HOST:?set DEPLOY_HOST=user@your-server}"
DEST=projects/india-metro

# The link to raw can be slow, and replies larger than a few KB from raw can stall, which hangs rsync
# (it needs the server's file lists back). Files therefore go up one way, as a tar stream over ssh;
# anything that must mirror (--delete) is mirrored on the server itself.
push() { # local-dir remote-dir
  local i
  for i in 1 2 3 4 5; do
    tar -C "$1" -czf - . | ssh "$HOST" "mkdir -p $2 && tar -xzf - -C $2" && return 0
    echo "push retry $i ($1)" >&2; sleep 3
  done
  return 1
}
# Like push, but sends only the files that changed since the last deploy (a manifest of path and hash
# kept in .deploy/, not in git), and with --delete removes on the server what was removed here
# (files never uploaded, like the service feeds, are left alone).
send_batch() { # local-dir remote-dir file-list
  local i
  for i in 1 2 3 4 5 6 7 8; do
    tar -C "$1" -czf - -T "$3" 2>/dev/null | timeout 120 ssh "$HOST" "mkdir -p $2 && tar -xzf - -C $2 2>/dev/null" && return 0
    echo "batch retry $i" >&2; sleep 3
  done
  return 1
}
sync_up() { # local-dir remote-dir name [--delete]
  local man="$MAIN/.deploy/$3.manifest" new changed gone
  mkdir -p "$MAIN/.deploy"; touch "$man"
  new=$(mktemp); changed=$(mktemp); gone=$(mktemp)
  (cd "$1" && find . -type f -print0 | xargs -0 shasum | awk '{print $2" "$1}' | sort) > "$new"
  comm -13 "$man" "$new" | cut -d' ' -f1 > "$changed"
  if [ "${4:-}" = "--delete" ]; then comm -23 <(cut -d' ' -f1 "$man") <(cut -d' ' -f1 "$new") > "$gone"; fi
  echo "$3: $(wc -l < "$changed" | tr -d ' ') changed, $(wc -l < "$gone" | tr -d ' ') removed"
  if [ -s "$changed" ]; then
    # in batches of about 1 MB, each with its own time limit: long streams to raw stall silently
    local batch i ok f size=0 n=0
    batch=$(mktemp)
    while IFS= read -r f || [ -n "$f" ]; do
      echo "$f" >> "$batch"; size=$((size + $(stat -f %z "$1/$f")))
      if [ $size -gt 1000000 ]; then send_batch "$1" "$2" "$batch" || return 1; : > "$batch"; size=0; fi
    done < "$changed"
    if [ -s "$batch" ]; then send_batch "$1" "$2" "$batch" || return 1; fi
  fi
  if [ -s "$gone" ]; then ssh "$HOST" "cd $2 && xargs rm -f" < "$gone"; fi
  cp "$new" "$man"
  return 0
}
put() { # local-file... remote-dir
  local dir="${@: -1}" files=("${@:1:$#-1}")
  tar -czf - "${files[@]}" | ssh "$HOST" "mkdir -p $dir && tar -xzf - -C $dir"
}

# Ship exactly what is committed: build in a throwaway worktree of HEAD, so
# uncommitted or half-written files in the working copy never reach the site.
BUILD="$(mktemp -d)"
git -C "$REPO" worktree add --detach --quiet "$BUILD" HEAD
trap 'git -C "$REPO" worktree remove --force "$BUILD"' EXIT
ln -s "$REPO/node_modules" "$BUILD/node_modules"
cd "$BUILD"
echo "deploying $(git rev-parse --short HEAD)"

npx tsx scripts/validate.ts >/dev/null
npx tsx scripts/smoke.ts >/dev/null
npm run build
# every release is a new service worker: open apps reload into it, old caches go
sed -i "" "s/__BUILD__/$(git rev-parse --short HEAD)-$(date +%s)/" dist/sw.js

ssh "$HOST" "mkdir -p $DEST/site $DEST/service $DEST/scripts $DEST/deploy $DEST/builder-data $DEST/feedback-data $DEST/live-data"
# Seed the feed only if the server has none yet; the scraper owns it afterwards.
ssh "$HOST" "test -s $DEST/service/delhi.json" || (cd public/service && put delhi.json "$DEST/service")
# Hashed assets first and never deleted: a page still open from an older deploy (the Android app
# stays warm for hours) can then still load the chunks it asks for, e.g. the 3D view.
sync_up dist/assets "$DEST/site/assets" assets
mkdir -p "$BUILD.rest" && rsync -a --exclude assets dist/ "$BUILD.rest/"
sync_up "$BUILD.rest" "$DEST/site" site --delete; rm -rf "$BUILD.rest"
if [ -n "${SITE_ONLY:-}" ]; then echo "site only: scripts, builder data and containers left as they are"; exit 0; fi
# Builder planning data, PMTiles included (those are not in git: taken from the working copy).
# only when it changed (100 MB of tiles): compare a fingerprint of names, sizes and dates
BD_HASH=$(cd "$MAIN/builder-data" && find . -type f -exec stat -f '%N %z %m' {} + | sort | shasum | cut -c1-16)
if [ "$(ssh "$HOST" "cat $DEST/builder-data/.fingerprint 2>/dev/null")" != "$BD_HASH" ]; then
  push "$MAIN/builder-data" "$DEST/builder-data.new" && ssh "$HOST" "rsync -a --delete $DEST/builder-data.new/ $DEST/builder-data/ && rm -rf $DEST/builder-data.new && echo $BD_HASH > $DEST/builder-data/.fingerprint"
fi
# the alerts' ids are those of the static feed this build exports (rt_index.json is read back from that export);
# gtfs_rt.py needs the generated bindings beside it (rt/) and protobuf in its container (deploy/gtfsrt.Dockerfile)
npx tsx scripts/rt_index.ts >/dev/null
(cd scripts && put scrape_dmrc.py feedback_relay.py cmrl_ridership.py bmrcl_ridership.py suburban_live.py suburban-expected.json gtfs_rt.py rt_index.json rt/gtfs_realtime_pb2.py "$DEST/scripts")
ssh "$HOST" "test -s $DEST/service/cmrl-ridership.json" || (cd public/service && put cmrl-ridership.json "$DEST/service")
push deploy "$DEST/deploy"
put ARCHITECTURE.md README.md deploy.sh "$DEST"
ssh "$HOST" "cd $DEST/deploy && rm -f Caddyfile && docker compose up -d && docker restart india-metro-scraper india-metro-feedback india-metro-cmrl india-metro-bmrcl india-metro-suburban india-metro-gtfsrt >/dev/null && sleep 2 && docker exec india-metro-web caddy reload --config /etc/caddy/Caddyfile && docker exec india-metro-web wget -qO- http://127.0.0.1/ | head -c 120; echo"
