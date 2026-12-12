#!/usr/bin/env bash
# Runs on the server, from /opt/almafarms. Starts the version named in IMAGE_TAG and checks it.
# Usage: IMAGE_PREFIX=ghcr.io/owner/almafarms IMAGE_TAG=<commit> ./infra/deploy.sh
set -euo pipefail
: "${IMAGE_PREFIX:?}" "${IMAGE_TAG:?}"
export IMAGE_PREFIX IMAGE_TAG

# Remember the version, so `docker compose` by hand and a reboot use the same one.
grep -vE '^(IMAGE_PREFIX|IMAGE_TAG)=' .env > .env.next
printf 'IMAGE_PREFIX=%s\nIMAGE_TAG=%s\n' "$IMAGE_PREFIX" "$IMAGE_TAG" >> .env.next

docker compose pull --quiet
docker compose up -d --wait --wait-timeout 180 --remove-orphans
chmod 600 .env.next && mv .env.next .env

api_domain="$(sed -n 's/^API_DOMAIN=//p' .env)"
admin_domain="$(sed -n 's/^ADMIN_DOMAIN=//p' .env)"
curl --fail --silent --show-error --retry 10 --retry-delay 3 --retry-all-errors "https://$api_domain/v1/health"
echo
curl --fail --silent --show-error --retry 5 --retry-delay 3 --retry-all-errors -o /dev/null "https://$admin_domain/login"

docker image prune --force --filter until=168h > /dev/null
echo "deployed $IMAGE_TAG"
