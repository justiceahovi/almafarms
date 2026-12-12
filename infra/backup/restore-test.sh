#!/bin/sh
# Restores a backup into a separate database and checks it. Never touches the live one.
# The private key is read from standard input so it is not stored on the server:
#   docker compose exec -T backup restore-test < age-private-key.txt
# Options: restore-test [backup name] [--keep]
set -eu
set -o pipefail

: "${BACKUP_TARGET:?}"
name="" keep=no
for arg in "$@"; do
  case "$arg" in
    --keep) keep=yes ;;
    *) name="$arg" ;;
  esac
done
if [ -z "$name" ]; then
  name="$(rclone lsf --include 'almafarms-*.dump.age' "$BACKUP_TARGET" | sort | tail -n 1)"
  [ -n "$name" ] || { echo "no backups found" >&2; exit 1; }
fi

umask 077
work="$(mktemp -d)"
db="restore_$(date -u +%Y%m%d%H%M%S)"
cleanup() {
  rm -rf "$work"
  [ "$keep" = yes ] || dropdb --if-exists "$db"
}
trap cleanup EXIT

cat > "$work/key"
rclone copyto "$BACKUP_TARGET/$name" "$work/backup.age"
createdb "$db"
age --decrypt --identity "$work/key" "$work/backup.age" |
  pg_restore --exit-on-error --no-owner --dbname "$db"

tables="$(psql -XAt -d "$db" -c "select count(*) from information_schema.tables where table_schema = 'public'")"
migrations="$(psql -XAt -d "$db" -c 'select count(*) from _prisma_migrations where finished_at is not null')"
[ "$tables" -gt 0 ] && [ "$migrations" -gt 0 ] || { echo "restore is empty: $name" >&2; exit 1; }
echo "restore ok: $name ($tables tables, $migrations migrations)"
[ "$keep" = no ] || echo "kept as database: $db"
