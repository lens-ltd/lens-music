import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { requireMigrated } from '../src/helpers/database.helper';
import { createTestApp } from './utils/create-test-app';

describe('What the API may do in its database (e2e)', () => {
  let app: INestApplication;
  const db = (sql: string) => app.get(DataSource).query(sql);

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('signs in with a login of its own, on tables that are up to date', async () => {
    const [{ name, owned }] = await db(
      `SELECT current_user AS "name", (SELECT COUNT(*)::int FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relowner = current_user::regrole) AS "owned"`,
    );
    expect(name).toMatch(/^lens_app/);
    expect(owned).toBe(0);
    await requireMigrated(app.get(DataSource));
  });

  it('adds to the audit log and cannot rewrite it', async () => {
    await db(`INSERT INTO "audit_logs" ("action", "method", "route") VALUES ('test.rights', 'GET', '/')`);
    for (const change of [`UPDATE "audit_logs" SET "action" = 'x'`, `DELETE FROM "audit_logs"`, `TRUNCATE "audit_logs"`]) {
      await expect(db(change)).rejects.toThrow('permission denied');
    }
  });

  it('adds to the ledger, only what adds up, and cannot rewrite it', async () => {
    const [{ transaction, a, b }] = await db(
      `WITH t AS (INSERT INTO "ledger_transactions" ("kind") VALUES ('SALES') RETURNING "id"),
            a AS (INSERT INTO "ledger_accounts" ("kind") VALUES ('TEST_A') RETURNING "id"),
            b AS (INSERT INTO "ledger_accounts" ("kind") VALUES ('TEST_B') RETURNING "id")
       SELECT t."id" AS "transaction", a."id" AS "a", b."id" AS "b" FROM t, a, b`,
    );
    const add = (...entries: Array<[string, string, number]>) =>
      db(
        `INSERT INTO "ledger_entries" ("transaction_id", "account_id", "currency", "amount_minor") VALUES ${entries
          .map(([account, currency, amount]) => `('${transaction}', '${account}', '${currency}', ${amount})`)
          .join(', ')}`,
      );
    await add([a, 'USD', 5], [b, 'USD', -5]);
    await expect(add([a, 'USD', 5])).rejects.toThrow('add up to zero');
    await expect(add([a, 'USD', 5], [b, 'RWF', -5])).rejects.toThrow('add up to zero');
    for (const table of ['ledger_accounts', 'ledger_transactions', 'ledger_entries', 'commission_rates']) {
      await expect(db(`DELETE FROM "${table}"`)).rejects.toThrow('permission denied');
    }
    await expect(db(`UPDATE "ledger_entries" SET "amount_minor" = 0`)).rejects.toThrow('permission denied');
    await expect(db(`INSERT INTO "commission_rates" VALUES (now(), 0)`)).rejects.toThrow('permission denied');
  });

  it('cannot change tables or the list of migrations', async () => {
    await expect(db(`CREATE TABLE "extra" ("id" int)`)).rejects.toThrow('permission denied');
    await expect(db(`DROP TABLE "genres"`)).rejects.toThrow('must be owner');
    await expect(db(`ALTER TABLE "user" ADD "extra" int`)).rejects.toThrow('must be owner');
    await expect(db(`DELETE FROM "migrations"`)).rejects.toThrow('permission denied');
  });
});
