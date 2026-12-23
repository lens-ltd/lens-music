#!/usr/bin/env bash
# Writes one encrypted copy of the database. See docs/security/backups.md.
#
#   BACKUP_PUBLIC_KEY=backup-public.pem BACKUP_DIR=/backups scripts/backup.sh
#
# Reads DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME and PGSSLMODE (default:
# require, except on this computer). Needs pg_dump, psql and OpenSSL 3. The
# public key can only lock: keep its private half away from the server.
set -euo pipefail
umask 077

: "${BACKUP_PUBLIC_KEY:?the certificate to encrypt with}" "${BACKUP_DIR:?the folder to write to}"
: "${DB_HOST:?}" "${DB_USER:?}" "${DB_NAME:?}"
KEEP_DAYS=30
KEEP_MONTHS=12

export PGHOST=$DB_HOST PGPORT=${DB_PORT:-5432} PGUSER=$DB_USER PGPASSWORD=${DB_PASSWORD:-} PGDATABASE=$DB_NAME
case $DB_HOST in localhost | 127.0.0.1) ;; *) export PGSSLMODE=${PGSSLMODE:-require} ;; esac

mkdir -p "$BACKUP_DIR"
name="lens-$(date -u +%Y%m%dT%H%M%SZ)"
work=$(mktemp -d "$BACKUP_DIR/.unfinished-XXXXXX")
trap 'rm -rf "$work"' EXIT

# Rows per table, before and after: a restored copy must lie between the two.
count_rows() {
  psql -XAtq -F ' ' -v ON_ERROR_STOP=1 -c "
    SELECT c.relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]
      FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') ORDER BY 1"
}

count_rows > "$work/before"
# The job queue is left out: the API builds its schema again, and an old job must not run twice.
pg_dump --format=custom --no-owner --no-privileges --exclude-schema=pgboss |
  openssl cms -encrypt -binary -stream -outform DER -aes-256-gcm -out "$work/$name.dump.cms" "$BACKUP_PUBLIC_KEY"
count_rows > "$work/after"
join "$work/before" "$work/after" > "$work/$name.counts"
test -s "$work/$name.counts"

(cd "$work" && openssl dgst -sha256 -r "$name.dump.cms" "$name.counts" > "$name.sha256")
# The checksum last: a backup without one is not finished.
mv "$work/$name.dump.cms" "$work/$name.counts" "$BACKUP_DIR/"
mv "$work/$name.sha256" "$BACKUP_DIR/"
echo "Wrote $name ($(wc -c < "$BACKUP_DIR/$name.dump.cms" | tr -d ' ') bytes)"

# Keeps the newest of each of the last 30 days and of the last 12 months that
# have one. It counts copies, not dates, so it never empties a folder that
# stopped receiving them.
cd "$BACKUP_DIR"
finished=$(ls | grep -E '^lens-[0-9]{8}T[0-9]{6}Z\.sha256$' | sed 's/\.sha256$//' | sort -r)
keep=$(
  awk -v n=$KEEP_DAYS '!seen[substr($0, 6, 8)]++ && ++kept <= n' <<< "$finished"
  awk -v n=$KEEP_MONTHS '!seen[substr($0, 6, 6)]++ && ++kept <= n' <<< "$finished"
)
for old in $finished; do
  grep -qx "$old" <<< "$keep" && continue
  rm -f -- "$old.sha256" "$old.dump.cms" "$old.counts"
  echo "Removed $old"
done
