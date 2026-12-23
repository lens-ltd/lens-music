# Secrets

Every secret the product uses, where it is and how to replace it. **Never write a value here.** Values are in the host's settings and in the team's password manager.

After replacing one, restart the API and check `/api/health/ready`. Replace all of them when someone who could read them leaves the team, and at least once a year.

| Secret | Used for | Replace it by | What happens to users |
|---|---|---|---|
| `DB_PASSWORD` | The API's login to the database | `ALTER ROLE lens_app PASSWORD …`, then the setting | Nothing, if the restart follows at once |
| Password of `lens_migrator` | Changing tables, taking backups | The same, for that role | Nothing |
| `JWT_SECRET` | Signing access tokens and audio links | `openssl rand -base64 48`, then the setting | A page open at that moment signs in again by itself. This does **not** end sessions: see the runbook |
| `MFA_ENCRYPTION_KEY` | Locking the keys of authenticator apps | `openssl rand -base64 32`. Delete the old keys first: see the runbook | Everyone sets up two-step sign-in again |
| `PARTNER_…` (one per delivery partner; the partner names its variable) | Deliveries to that partner | Ask the partner for a new key, change the setting, then have the old one revoked | Nothing |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | All files | Make a second key in Cloudinary, change the settings, then delete the first | Nothing |
| `RESEND_API_KEY` | Sending email | Make a second key in Resend, change the setting, then delete the first | Nothing |
| `ADMIN_INITIAL_PASSWORD` | The first admin, once | Remove the setting after the first sign-in | Nothing |
| Private half of the backup key, and its password | Opening backups | Make a new pair: see `backups.md`. Keep the old half as long as its backups | Nothing |
| Partner credentials | Delivering to stores | Ask the partner | Nothing |

`VITE_*` settings are built into the site and anyone can read them. Never put a secret in one.

CI searches the whole git history for secrets on every pull request. If one was committed, replace it first; removing it from the history does not make it secret again.
