#!/usr/bin/env bash
# Build the suburban rail map from a clean HEAD and publish it at maps.reclaimchennai.city/suburban.
# Old hashed assets stay, so a page left open across a release can still load its chunks.
set -euo pipefail
export COPYFILE_DISABLE=1  # no macOS ._ files in the tar
REPO="$(cd "$(dirname "$0")" && pwd)"
HOST="${DEPLOY_HOST:?set DEPLOY_HOST=user@your-server}"
DEST=projects/maps-site/suburban
BUILD="$(mktemp -d)"
git -C "$REPO" worktree add --detach --quiet "$BUILD" HEAD
trap 'git -C "$REPO" worktree remove --force "$BUILD"' EXIT
ln -s "$REPO/node_modules" "$BUILD/node_modules"
cd "$BUILD"
echo "deploying suburban map $(git rev-parse --short HEAD)"
npx tsx scripts/suburban_smoke.ts >/dev/null
npm run -s build:suburban
ssh "$HOST" "mkdir -p $DEST/assets"
for d in dist-suburban/suburban/assets dist-suburban/suburban; do
  for i in 1 2 3 4 5; do
    tar -C "$d" --exclude ./assets -czf - . | timeout 180 ssh "$HOST" "tar -xzf - -C ~/$( [ "$d" = dist-suburban/suburban ] && echo "$DEST" || echo "$DEST/assets" )" && break
    echo "retry $i" >&2; sleep 3
  done
done
ssh "$HOST" "curl -s -o /dev/null -w 'suburban: %{http_code}\n' https://maps.reclaimchennai.city/suburban/"
