#!/usr/bin/env bash
# Proves that a backup can be used: restores it into a database of its own,
# runs the pending migrations, compares the rows of every table, and removes
# that database. See docs/security/backups.md.
#
#   BACKUP_PRIVATE_KEY=backup-private.pem scripts/restore-check.sh /backups/lens-….dump.cms
#
# Uses the server in CHECK_DB_HOST, CHECK_DB_PORT, CHECK_DB_USER and
# CHECK_DB_PASSWORD, never the DB_* settings, so it cannot touch the real one.
# KEEP=1 leaves the restored database in place, for a real recovery.
set -euo pipefail
umask 077

backup=${1:?the .dump.cms file to check}
: "${BACKUP_PRIVATE_KEY:?the private half of the backup key}"
folder=$(cd "$(dirname "$backup")" && pwd)
name=$(basename "$backup" .dump.cms)
root=$(cd "$(dirname "$0")/.." && pwd)
started=$(date +%s)

export PGHOST=${CHECK_DB_HOST:-127.0.0.1} PGPORT=${CHECK_DB_PORT:-5432} PGUSER=${CHECK_DB_USER:-postgres} PGPASSWORD=${CHECK_DB_PASSWORD:-}
copy="lens_restore_$(date -u +%Y%m%d%H%M%S)_$$"
plain=$(mktemp)
made=
cleanup() {
  rm -f "$plain" "$plain.counts"
  if [ -n "$made" ] && [ -z "${KEEP:-}" ]; then dropdb "$copy"; fi
}
trap cleanup EXIT

echo "1. The files are as they were written"
(cd "$folder" && for file in "$name.dump.cms" "$name.counts"; do
  grep -qxF "$(openssl dgst -sha256 -r "$file")" "$name.sha256" || { echo "$file does not match its checksum" >&2; exit 1; }
done)

echo "2. Restore into $copy"
openssl cms -decrypt -binary -inform DER -inkey "$BACKUP_PRIVATE_KEY" -in "$folder/$name.dump.cms" -out "$plain"
createdb "$copy" && made=1
# As SQL, less one setting that a newer pg_dump writes and an older server refuses.
pg_restore --no-owner --no-privileges -f - "$plain" | sed '/^SET transaction_timeout = 0;$/d' |
  psql -Xq -v ON_ERROR_STOP=1 -d "$copy" > /dev/null

echo "3. Compare the rows"
while read -r table before after; do
  restored=$(psql -XAtq -d "$copy" -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM public.\"$table\"")
  low=$((before < after ? before : after)) high=$((before < after ? after : before))
  if [ "$restored" -lt "$low" ] || [ "$restored" -gt "$high" ]; then
    echo "$table has $restored rows; the backup was taken with $low to $high" >&2
    exit 1
  fi
  case $table in user | releases | tracks | ledger_*) echo "   $table: $restored" ;; esac
done < "$folder/$name.counts"

echo "4. Run the migrations that came after it"
(cd "$root/api" && NODE_ENV=${NODE_ENV:-development} DB_SSL=${CHECK_DB_SSL:-false} DB_HOST=$PGHOST DB_PORT=$PGPORT DB_USER=$PGUSER \
  DB_PASSWORD=$PGPASSWORD DB_NAME=$copy npm run -s migration:run > "$plain.counts" 2>&1) || { cat "$plain.counts" >&2; exit 1; }

echo "The backup works. It took $(($(date +%s) - started)) seconds."
[ -z "${KEEP:-}" ] || echo "Kept as $copy on $PGHOST."
