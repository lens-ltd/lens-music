# Backups

`scripts/backup.sh` writes one encrypted copy of the database. `scripts/restore-check.sh` proves that a copy can be restored. Neither runs by itself yet: the owner still has to choose where the copies are kept.

## Targets, for the owner to confirm

| | Suggested |
|---|---|
| Most data that may be lost | 24 hours, so one backup a day |
| Time to be running again | 4 hours |
| Copies kept | 30 daily and 12 monthly. The script removes older ones |

## What is not in it

- **Audio, artwork and verification documents.** They are in Cloudinary, and the database holds only their addresses. Losing the Cloudinary account loses the masters, whatever this backup holds. Turn on Cloudinary's own backup, or keep a second copy of the masters elsewhere.
- **Queued jobs.** The `pgboss` schema is left out, so an email that was waiting is not sent twice.
- **Settings and secrets.** See `secrets.md`. Without the same `MFA_ENCRYPTION_KEY`, everyone sets up two-step sign-in again.

## Set it up once

1. On a computer that is not the server, make the key pair:

   ```sh
   openssl req -x509 -newkey rsa:3072 -days 3650 -subj "/CN=Lens Music backups" -keyout backup-private.pem -out backup-public.pem
   ```

   It asks for a password for the private half. Keep that half and its password in the team's password manager, readable by at least two people. **If it is lost, no backup can be opened.**
2. Put `backup-public.pem` where the backup job runs. It can lock a backup and cannot open one.
3. Run this every day, on a machine with `pg_dump` (the server's version or newer), `psql` and OpenSSL 3:

   ```sh
   BACKUP_PUBLIC_KEY=backup-public.pem BACKUP_DIR=/backups scripts/backup.sh
   ```

   It reads the `DB_*` settings. Use a login that can read every table; `lens_migrator` can. It returns an error code when anything fails, so let the scheduler report that.
4. Copy the folder to storage with another provider than the database, where the server may add files and not delete them.

Each backup is three files: the encrypted copy (`.dump.cms`), the rows per table (`.counts`) and the checksum of both (`.sha256`). A backup without its `.sha256` was not finished.

## Check it

Every month, on a computer that has the private key and a local Postgres:

```sh
BACKUP_PRIVATE_KEY=backup-private.pem scripts/restore-check.sh /backups/lens-20270101T020000Z.dump.cms
```

It uses `CHECK_DB_*`, never the `DB_*` settings, so it cannot touch the real database. It compares every table and prints how long it took. CI does the same each month with made-up data, which tests the scripts and not your backups.

## Recover

1. Stop the API, so that nothing writes.
2. Restore into a new database and keep it: `KEEP=1 CHECK_DB_HOST=… CHECK_DB_USER=lens_migrator CHECK_DB_PASSWORD=… CHECK_DB_SSL=true scripts/restore-check.sh <file>`. It prints the name of the database.
3. Run `api/scripts/db-roles.sql` on it, set `DB_NAME`, and start the API.
4. End every session: a session that was ended after the backup is open again. `incident-runbook.md` has the command.
5. Tell users what was lost: everything after the time in the file's name.
