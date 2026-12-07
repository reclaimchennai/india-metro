#!/usr/bin/env bash
# One-off: serve India Metro at metro.reclaim.city as well as metro.reclaimchennai.city.
# Adds a host block to the shared proxy on raw (~/projects/caddy/Caddyfile), the same way as
# maps.reclaim.city: behind Cloudflare (proxied, SSL mode Full), so the origin uses Caddy's internal
# certificate. Registers the host with Umami first (asks for sudo on raw). Run once, after the
# Cloudflare DNS record for metro.reclaim.city points at raw.
set -euo pipefail
ssh -t "${DEPLOY_HOST:?set DEPLOY_HOST=user@your-server}" 'set -euo pipefail
cd ~/projects/caddy
if grep -q "^metro.reclaim.city {" Caddyfile; then echo "metro.reclaim.city is already in the Caddyfile"; exit 0; fi
id=$(~/projects/umami/add-site.sh metro.reclaim.city | grep -oE "[0-9a-f-]{36}")
cp Caddyfile "Caddyfile.bak.$(date +%Y%m%d-%H%M%S)-metroreclaim"
# appended in place (>>), so the running container keeps seeing the same file
cat >> Caddyfile <<EOF

# metro.reclaim.city serves the same India Metro site as metro.reclaimchennai.city (2026-11-23).
# Behind Cloudflare like maps.reclaim.city: Cloudflare (SSL mode Full) accepts the internal certificate.
metro.reclaim.city {
	tls internal
	import analytics ${id}
	encode zstd gzip
	reverse_proxy india-metro-web:80
}
EOF
docker exec caddy-caddy-1 caddy validate --config /etc/caddy/Caddyfile
docker exec caddy-caddy-1 caddy reload --config /etc/caddy/Caddyfile
echo "metro.reclaim.city added (analytics ${id})"'
