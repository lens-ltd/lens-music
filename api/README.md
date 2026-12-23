# Lens Music

API for Lens Music - a music distribution service.

## Testing

```bash
npm test            # unit tests (src/**/*.spec.ts), no database
npm run typecheck   # includes test files
npm run test:e2e    # boots the full app against a throwaway Postgres
```

`test:e2e` needs Postgres. With Docker running, it starts a `postgres:16-alpine` container (testcontainers). Without Docker, point it at any Postgres server. It creates a `lens_e2e_<timestamp>` database there and drops it afterwards:

```bash
E2E_DB_HOST=localhost E2E_DB_USER=$USER npm run test:e2e
# also: E2E_DB_PORT (5432), E2E_DB_PASSWORD, E2E_DB_NAME (admin database, default "postgres")
```

Outgoing email is stubbed in e2e runs (`test/utils/create-test-app.ts`).

## On a server

The build needs the development packages; the running API does not. With `NODE_ENV=production`, `npm ci` leaves them out, so ask for them in the build step:

```bash
npm ci --include=dev && npm run build && npm prune --omit=dev
npm start
```

A server has no `ts-node`, so run the scripts from the build: `migration:run:dist`, `migration:show:dist`, `seed:dist`, `audio:make-private:dist` and `phones:backfill:dist`.

### As a container

`api/Dockerfile` builds an image with the compiled code and no development packages. It runs as an ordinary user and listens on `PORT` (8080). Give it the settings in `.env.example` as environment variables. Mount a volume at `/data/packages` to keep built delivery packages, or set `DELIVERY_PACKAGE_STORAGE=cloudinary`. The same image runs the scripts, for example `docker run … node dist/seeds/index.js`.

### Health checks

| Address | Answers 200 when | Use it for |
|---|---|---|
| `/api/health` | the API runs | the host's own health check, which also keeps the instance awake |
| `/api/health/ready` | the database answers and jobs are being worked | monitoring; it says which of the two is unavailable |

Do not let the host restart the API on `/api/health/ready`: a restart does not bring a database back.

### Logs

Outside development, each line is JSON. A line written while answering a request has its `requestId`, and one written by a job has its `jobId`. Passwords, tokens and cookies are replaced with `[hidden]`.

## Database logins

The running API needs to read and write rows, not to change tables. `scripts/db-roles.sql` sets up two logins for that:

| Login | Used by | Can |
|---|---|---|
| `lens_migrator` | the deploy step `npm run migration:run:dist` | own and change every table |
| `lens_app` | the running API | read and write rows; only add to and read the audit log; run its job queue |

To switch a database over:

1. Back it up, then run the script as the login that owns the tables now: `psql "<address>" -v ON_ERROR_STOP=1 -1 -f api/scripts/db-roles.sql`.
2. Give both logins a password with `\password lens_migrator` and `\password lens_app`.
3. Add a deploy step that runs `npm run migration:run:dist` with `DB_USER=lens_migrator`, before the new API starts.
4. Set `DB_USER=lens_app`, its password and `DB_MIGRATE_ON_BOOT=false` on the API. It then refuses to start when a migration is missing.

On an empty database, run the script before the first migration and again after it. The e2e suite runs with these same rights.

**Certificate.** Set `DB_SSL_CA` to your database provider's certificate: its text, or the path of its file. In production a certificate that cannot be checked is refused. `DB_SSL_ALLOW_UNVERIFIED=true` accepts any, with a warning at every start.

## Limits and proxies

- Every caller is limited to 300 requests a minute. Sign-in, sign-up, email links and uploads have lower limits, all listed in `src/modules/rate-limit/rate-limits.ts`. A refused request gets 429 with `Retry-After`.
- Counts are kept in memory. That is correct while the API runs as **one instance**; with more, move them to shared storage first.
- `TRUST_PROXY_HOPS` says how many proxies are in front of the API. To check it, sign in and compare the IP address in the audit log with your own.
- Sessions use a cookie that browsers only send within one site, so the API must be on a subdomain of the site's own domain (for example `api.lens.rw` for `music.lens.rw`). On any other domain, people are signed out each time they reload.
- `JWT_SECRET` needs at least 32 characters. Changing it signs everyone out.
- `MFA_ENCRYPTION_KEY` locks the keys of authenticator apps in the database. Keep a copy somewhere safe: if it is lost or changed, nobody who uses two-step sign-in can sign in with a code until an administrator resets them.
- A request is answered with 503 after 30 seconds, and a JSON body may be at most 1 MB. Mark an endpoint that receives a file with `@LongRunning()`.
- An error the API did not expect is answered with "Something went wrong" and a `requestId`, which is also the `X-Request-Id` header. Search the log for it to find the cause.
- `NODE_ENV` must be set: `development`, `test`, `staging` or `production`. The API does not start without it.
- A request field the API does not know is dropped, and its name is logged as "Unknown fields in a request". Once that stays quiet for a release, set `REFUSE_UNKNOWN_FIELDS=true` to answer 400 instead.

## Phone numbers

Phone numbers are stored in E.164 (`+250788123456`). Request DTOs use `@PhoneNumberField()` (`src/helpers/phone.helper.ts`), which normalizes the value and rejects numbers that can't be dialed. A blank value clears the number.

To convert numbers saved before this validation existed:

```bash
npm run phones:backfill            # dry run: lists what would change
npm run phones:backfill -- --apply # writes the changes
```

Audio uploaded before private storage existed is moved with a script. Run it
once, after the new API is live. It can be stopped and started again.

```bash
npm run audio:make-private            # dry run: counts the files
npm run audio:make-private -- --apply # moves them
```

Local numbers without a calling code are read as Rwandan. Values that still can't be parsed are left unchanged and logged, so they can be fixed by hand.
