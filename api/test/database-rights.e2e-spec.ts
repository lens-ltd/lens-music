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

  it('cannot change tables or the list of migrations', async () => {
    await expect(db(`CREATE TABLE "extra" ("id" int)`)).rejects.toThrow('permission denied');
    await expect(db(`DROP TABLE "genres"`)).rejects.toThrow('must be owner');
    await expect(db(`ALTER TABLE "user" ADD "extra" int`)).rejects.toThrow('must be owner');
    await expect(db(`DELETE FROM "migrations"`)).rejects.toThrow('permission denied');
  });
});
