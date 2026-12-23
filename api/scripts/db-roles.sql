-- Two logins for the API's database.
--
--   lens_migrator  owns the tables and changes them: `npm run migration:run`
--   lens_app       reads and writes rows: what the running API signs in as
--
-- Run it on the API's own database, as the login that owns the tables now:
--
--   psql "<connection address>" -v ON_ERROR_STOP=1 -1 -f api/scripts/db-roles.sql
--
-- It can be run again at any time. On an empty database, run it once before the
-- first migration and once after, so the limits on single tables apply.
--
-- It sets no passwords. Until they have one, the two logins cannot be used:
--
--   \password lens_migrator
--   \password lens_app

DO $$ BEGIN CREATE ROLE lens_migrator LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE lens_app LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Handing a table over takes membership of the role that receives it.
GRANT lens_migrator, lens_app TO CURRENT_USER;

DO $$
DECLARE
  item record;
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO lens_app', current_database());
  EXECUTE format('GRANT CONNECT, CREATE ON DATABASE %I TO lens_migrator', current_database());

  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
  GRANT USAGE, CREATE ON SCHEMA public TO lens_migrator;
  GRANT USAGE ON SCHEMA public TO lens_app;

  -- Tables, views and free-standing sequences. A sequence that belongs to a
  -- column moves with its table; what belongs to an extension stays.
  FOR item IN
    SELECT c.oid::regclass AS name
      FROM pg_class c
     WHERE c.relnamespace = 'public'::regnamespace
       AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
       AND c.relowner <> 'lens_migrator'::regrole
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a', 'i', 'e'))
     ORDER BY c.relkind = 'S'
  LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO lens_migrator', item.name);
  END LOOP;

  FOR item IN
    SELECT t.oid::regtype AS name
      FROM pg_type t
     WHERE t.typnamespace = 'public'::regnamespace
       AND t.typtype = 'e'
       AND t.typowner <> 'lens_migrator'::regrole
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = t.oid AND d.classid = 'pg_type'::regclass AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE %s OWNER TO lens_migrator', item.name);
  END LOOP;

  FOR item IN
    SELECT p.oid::regprocedure AS name
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.proowner <> 'lens_migrator'::regrole
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER ROUTINE %s OWNER TO lens_migrator', item.name);
  END LOOP;

  -- Rows only, in every table there is and every one a migration adds.
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lens_app;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lens_app;
  ALTER DEFAULT PRIVILEGES FOR ROLE lens_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lens_app;
  ALTER DEFAULT PRIVILEGES FOR ROLE lens_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO lens_app;

  -- The API adds to the audit log and reads it; it cannot rewrite it.
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE UPDATE, DELETE ON public.audit_logs FROM lens_app;
  END IF;
  -- Security events are added and, after 12 months, deleted. Never changed.
  IF to_regclass('public.security_events') IS NOT NULL THEN
    REVOKE UPDATE ON public.security_events FROM lens_app;
  END IF;
  -- The ledger only grows (MONEY-1). Lens's share changes with a migration.
  FOR item IN
    SELECT to_regclass('public.' || t.name) AS name
      FROM unnest(ARRAY['ledger_accounts', 'ledger_transactions', 'ledger_entries', 'commission_rates']) AS t(name)
     WHERE to_regclass('public.' || t.name) IS NOT NULL
  LOOP
    EXECUTE format('REVOKE UPDATE, DELETE ON %s FROM lens_app', item.name);
  END LOOP;
  IF to_regclass('public.commission_rates') IS NOT NULL THEN
    REVOKE INSERT ON public.commission_rates FROM lens_app;
  END IF;
  -- Which migrations ran is for the migrator to write.
  IF to_regclass('public.migrations') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON public.migrations FROM lens_app;
  END IF;

  -- The job queue looks after its own schema, so the API owns that one.
  IF to_regnamespace('pgboss') IS NULL THEN
    CREATE SCHEMA pgboss AUTHORIZATION lens_app;
  ELSE
    GRANT USAGE, CREATE ON SCHEMA pgboss TO lens_app;
    FOR item IN
      SELECT c.oid::regclass AS name
        FROM pg_class c
       WHERE c.relnamespace = 'pgboss'::regnamespace
         AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
         AND c.relowner <> 'lens_app'::regrole
         AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.refclassid = 'pg_class'::regclass AND d.refobjsubid > 0 AND d.deptype IN ('a', 'i'))
       ORDER BY c.relkind = 'S'
    LOOP
      EXECUTE format('ALTER TABLE %s OWNER TO lens_app', item.name);
    END LOOP;
    FOR item IN
      SELECT t.oid::regtype AS name FROM pg_type t
       WHERE t.typnamespace = 'pgboss'::regnamespace AND t.typtype = 'e' AND t.typowner <> 'lens_app'::regrole
    LOOP
      EXECUTE format('ALTER TYPE %s OWNER TO lens_app', item.name);
    END LOOP;
    FOR item IN
      SELECT p.oid::regprocedure AS name FROM pg_proc p
       WHERE p.pronamespace = 'pgboss'::regnamespace AND p.proowner <> 'lens_app'::regrole
    LOOP
      EXECUTE format('ALTER ROUTINE %s OWNER TO lens_app', item.name);
    END LOOP;
    ALTER SCHEMA pgboss OWNER TO lens_app;
  END IF;
END $$;
