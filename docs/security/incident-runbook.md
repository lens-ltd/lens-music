# When something is wrong

For whoever notices first. Work from the top. Write down the time of everything you do.

**Contact:** music@lens.rw. The owner should add the names and phone numbers of two people who can reach the host, the database and Cloudinary, in the team's password manager and not here.

## 1. Contain

Do the smallest thing that stops it.

| What you see | Do this |
|---|---|
| One account was taken over | Users → the person → Deactivate. It ends their sessions. Then check their releases, contributors and roles |
| A staff account was taken over | The same, and read what it did: Audit log, filtered by that person, both tabs |
| Someone was given a role they should not have | Users → the person → Edit roles |
| Many accounts, or you do not know which | End every session (below) |
| Audio or documents leaked | Find who opened them: Audit log → Security → Audio opened. Links stop working after 10 minutes |
| A wrong release went to a store | Request a takedown on the release, and call the store |
| A secret leaked | Replace it now (step 2) |
| It goes on, and you do not know how | Stop the API at the host. The site then shows errors, and nobody can read or change anything |

**Keep the evidence.** Before you restart or restore anything, save the host's log and take a backup (`backups.md`).

### End every session

On the database:

```sql
UPDATE sessions SET revoked_at = now(), revoked_reason = 'ENDED_BY_USER' WHERE revoked_at IS NULL;
```

Then restart the API, or wait one minute for it to notice. Everyone signs in again.

## 2. Replace the secrets

`secrets.md` lists each one and how. If you do not know what was read, replace all of them, in this order:

1. `DB_PASSWORD` and the password of `lens_migrator`.
2. `CLOUDINARY_*`, then `RESEND_API_KEY`.
3. `JWT_SECRET`, and end every session.
4. `MFA_ENCRYPTION_KEY`, only if the database leaked too. Stop the API, run this, then start it with the new key:

   ```sql
   DELETE FROM mfa_recovery_codes;
   DELETE FROM user_mfa;
   ```

   Until people set it up again, a password is enough to sign in, so end every session first and ask staff to do it the same day.

If the `user` table leaked, also ask everyone to choose a new password.

## 3. Tell people

- **The owner:** at once.
- **The authority:** Rwanda's law on personal data and privacy sets a short time limit for reporting a leak of personal data. Ask a lawyer the same day which limits apply, also for users in other countries.
- **The people affected:** what happened, which data, what we did, what they should do. No guesses. Send it from music@lens.rw.
- **Stores and partners**, if their data or credentials were part of it.

`data-map.md` says which data is where.

## 4. Recover

1. Fix the cause, with a test that failed before the fix.
2. If data was changed or lost, follow "Recover" in `backups.md`.
3. Watch Audit log → Security for a week.

## 5. Look back

Within a week, write down: what happened and when, how it was noticed, what worked, what was slow, and who does what by when. Blame nobody. Add what was missing to this file.

## Practise

Twice a year, two people pick one line of the table above and do it on a copy.
