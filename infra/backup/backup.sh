#!/bin/sh
# Dumps the database, encrypts it and copies it offsite. Runs nightly in the backup container.
# By hand: docker compose exec backup backup
set -eu
set -o pipefail

: "${AGE_RECIPIENT:?}" "${BACKUP_TARGET:?}"
keep_days="${BACKUP_KEEP_DAYS:-30}"
name="almafarms-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Encrypted as it is written, so no readable copy ever touches the disk.
pg_dump --format=custom | age --encrypt --recipient "$AGE_RECIPIENT" > "$work/$name"
rclone copyto "$work/$name" "$BACKUP_TARGET/$name"

# ID photos and proofs are already encrypted, with ENCRYPTION_KEY. Only new ones are copied, and
# nothing is removed offsite.
if [ -d /documents ]; then
  rclone copy --immutable /documents "$BACKUP_TARGET/documents"
fi

# Old backups go only after the new one is safely stored.
rclone delete --min-age "${keep_days}d" --include 'almafarms-*.dump.age' "$BACKUP_TARGET"

if [ -n "${BACKUP_PING_URL:-}" ]; then
  wget -q -T 20 -O /dev/null "$BACKUP_PING_URL" || echo "backup ping failed" >&2
fi
echo "backup stored: $name ($(wc -c < "$work/$name") bytes)"
