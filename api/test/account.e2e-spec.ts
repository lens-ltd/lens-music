import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { open } from '../src/helpers/secret-box.helper';
import { codeForStep, stepAt } from '../src/helpers/totp.helper';
import { LedgerAccountKind, LedgerTransactionKind } from '../src/entities/ledger.entity';
import { AccountDeletionService } from '../src/modules/account/account-deletion.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { UUID } from '../src/types/common.types';
import { createTestApp } from './utils/create-test-app';
import { bearer, mailsTo, registerUser, TEST_PASSWORD } from './utils/users';

type Person = { id: string; token: string; email: string };

/** Taking a copy of an account, and deleting it (ACCT-6). */
describe('Account export and deletion (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  const http = () => request(app.getHttpServer());
  const sql = (query: string, values: unknown[] = []) => dataSource.query(query, values);
  const join = async (name: string, roles?: string[]): Promise<Person> => {
    const email = `account-${name}@example.com`;
    return { ...(await registerUser(app, email, roles)), email };
  };
  const code = async ({ id }: Person) => {
    const [{ secret }] = await sql(`SELECT secret FROM user_mfa WHERE user_id = $1`, [id]);
    await sql(`UPDATE user_mfa SET last_used_step = NULL WHERE user_id = $1`, [id]);
    return codeForStep(open(secret, id), stepAt());
  };
  const post = (path: string, who: Person, body: object = {}) =>
    http().post(`/api${path}`).set(bearer(who.token)).send(body);
  const turnOnTwoSteps = async (who: Person) => {
    await post('/auth/mfa/setup', who, { currentPassword: TEST_PASSWORD }).expect(200);
    await post('/auth/mfa/confirm', who, { code: await code(who) }).expect(200);
  };
  const ask = async (who: Person) =>
    post('/account/deletion', who, { currentPassword: TEST_PASSWORD, code: await code(who) });
  const status = async (who: Person) =>
    (await http().get('/api/account/deletion').set(bearer(who.token)).expect(200)).body.data;
  const workspaceOf = async ({ id }: Person): Promise<UUID> =>
    (await sql(`SELECT id FROM workspaces WHERE personal_user_id = $1`, [id]))[0].id;
  const waitIsOver = async (who: Person) => {
    await sql(`UPDATE "user" SET deletion_due_at = now() - interval '1 minute' WHERE id = $1`, [who.id]);
    await app.get(AccountDeletionService).eraseDue();
  };
  const subjects = (who: Person) => mailsTo(who.email).map(({ subject }) => subject);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('hands over their own data for their password, and a code if they use one', async () => {
    const [who, other] = [await join('export'), await join('export-other')];
    for (const { person, name } of [{ person: who, name: 'Mine' }, { person: other, name: 'Not mine' }]) {
      await sql(`INSERT INTO contributors (name, workspace_id) VALUES ($1, $2)`, [name, await workspaceOf(person)]);
    }
    await post('/account/export', who, { currentPassword: 'wrong' }).expect(400);
    const { body } = await post('/account/export', who, { currentPassword: TEST_PASSWORD }).expect(200);
    expect(body.data.profile.email).toBe(who.email);
    expect(body.data.contributors.map(({ name }: { name: string }) => name)).toEqual(['Mine']);
    expect(body.data.sessions.length).toBeGreaterThan(0);
    expect(body.data.cutShort).toEqual([]);
    expect(JSON.stringify(body.data)).not.toMatch(/token_?hash|\$2[aby]\$|secret|Not mine/i);

    await turnOnTwoSteps(who);
    await post('/account/export', who, { currentPassword: TEST_PASSWORD }).expect(400);
    await post('/account/export', who, { currentPassword: TEST_PASSWORD, code: await code(who) }).expect(200);
  });

  it('asks for the password and a code, waits 14 days, and can be cancelled', async () => {
    const who = await join('cancel');
    const refused = await post('/account/deletion', who, { currentPassword: TEST_PASSWORD, code: '000000' }).expect(400);
    expect(refused.body.errorCode).toBe('mfa.neededFirst');
    await turnOnTwoSteps(who);
    await post('/account/deletion', who, { currentPassword: 'wrong', code: await code(who) }).expect(400);
    await post('/account/deletion', who, { currentPassword: TEST_PASSWORD, code: '000000' }).expect(400);
    expect((await status(who)).dueAt).toBeNull();

    const { dueAt } = (await ask(who)).body.data;
    expect((new Date(dueAt).getTime() - Date.now()) / 86_400_000).toBeCloseTo(14, 2);
    // Asking again does not move the day, and nothing happens before it.
    expect((await ask(who)).body.data.dueAt).toBe(dueAt);
    await app.get(AccountDeletionService).eraseDue();
    expect(await sql(`SELECT email FROM "user" WHERE id = $1`, [who.id])).toEqual([{ email: who.email }]);

    await http().delete('/api/account/deletion').set(bearer(who.token)).expect(200);
    await http().delete('/api/account/deletion').set(bearer(who.token)).expect(404);
    await app.get(AccountDeletionService).eraseDue();
    expect((await status(who)).dueAt).toBeNull();
    expect(subjects(who)).toEqual(
      expect.arrayContaining(['Your Lens Music account will be deleted', 'Your Lens Music account will not be deleted']),
    );
  });

  it('removes who they were and keeps the catalogue, the money and the log', async () => {
    const who = await join('gone');
    await turnOnTwoSteps(who);
    const workspace = await workspaceOf(who);
    const [contributor] = await sql(
      `INSERT INTO contributors (name, email, phone_number, date_of_birth, workspace_id, created_by_id)
       VALUES ('Stage Name', $1, '+250788000000', '1990-01-01', $2, $3) RETURNING id`,
      [who.email, workspace, who.id],
    );
    const [release] = await sql(
      `INSERT INTO releases (title, workspace_id, created_by_id, status) VALUES ('Still here', $1, $2, 'LIVE') RETURNING id`,
      [workspace, who.id],
    );
    await sql(`INSERT INTO release_contributors (release_id, contributor_id, role) VALUES ($1, $2, 'PRIMARY_ARTIST')`, [release.id, contributor.id]);
    const ledger = app.get(LedgerService);
    await dataSource.transaction(async (manager) => {
      const transaction = await ledger.open(manager, { kind: LedgerTransactionKind.SALES, actorId: null as never });
      await ledger.write(manager, transaction, [
        { accountId: await ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: workspace }), currency: 'USD', amount: 700n },
        { accountId: await ledger.accountOf(manager, { kind: LedgerAccountKind.LENS_REVENUE }), currency: 'USD', amount: -700n },
      ]);
    });
    expect(await status(who)).toMatchObject({
      blockers: [], liveReleases: 1, balances: [{ currency: 'USD', amountMinor: '700' }],
    });
    expect((await sql(`SELECT count(*)::int AS n FROM audit_logs WHERE actor_email = $1`, [who.email]))[0].n).toBeGreaterThan(0);

    await ask(who).then(({ status: answer }) => expect(answer).toBe(200));
    await waitIsOver(who);

    const [row] = await sql(`SELECT * FROM "user" WHERE id = $1`, [who.id]);
    expect(row).toMatchObject({
      name: 'Deleted account', email: `deleted-${who.id}@deleted.invalid`, status: 'INACTIVE', phone_number: null, deletion_due_at: null,
    });
    // Nothing anywhere still holds the address, but for the short-lived records of the job queue.
    const columns: Array<{ table: string; column: string }> = await sql(
      `SELECT c.table_name AS "table", c.column_name AS "column" FROM information_schema.columns c
         JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
        WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.data_type IN ('character varying', 'text', 'jsonb')`,
    );
    const left: string[] = [];
    for (const { table, column } of columns) {
      const [{ n }] = await sql(`SELECT count(*)::int AS n FROM "${table}" WHERE "${column}"::text ILIKE '%' || $1 || '%'`, [who.email]);
      if (n) left.push(`${table}.${column}`);
    }
    expect(left).toEqual([]);

    expect((await sql(`SELECT name, email, phone_number, date_of_birth FROM contributors WHERE id = $1`, [contributor.id]))[0]).toEqual({
      name: 'Stage Name', email: null, phone_number: null, date_of_birth: null,
    });
    expect(await sql(`SELECT title, status FROM releases WHERE id = $1 AND created_by_id = $2`, [release.id, who.id])).toEqual([
      { title: 'Still here', status: 'LIVE' },
    ]);
    expect(await sql(`SELECT role FROM release_contributors WHERE release_id = $1`, [release.id])).toHaveLength(1);
    const account = await dataSource.transaction((manager) => ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: workspace }));
    expect(await ledger.balances(account)).toEqual([{ currency: 'USD', amountMinor: '700' }]);
    expect((await sql(`SELECT count(*)::int AS n FROM audit_logs WHERE actor_id = $1`, [who.id]))[0].n).toBeGreaterThan(0);
    expect(await sql(`SELECT 1 FROM audit_logs WHERE actor_id = $1 AND (actor_email IS NOT NULL OR ip IS NOT NULL)`, [who.id])).toEqual([]);

    await http().get('/api/auth/me').set(bearer(who.token)).expect(401);
    await http().post('/api/auth/login').send({ email: who.email, password: TEST_PASSWORD }).expect(400);
    expect(subjects(who).at(-1)).toBe('Your Lens Music account was deleted');

    // Staff cannot bring it back, and the address is free again.
    const admin = await join('admin', ['SUPER_ADMIN']);
    await http().patch(`/api/users/${who.id}/status`).set(bearer(admin.token)).send({ status: 'ACTIVE' }).expect(409);
    await http().put(`/api/users/${who.id}/roles`).set(bearer(admin.token)).send({ roleIds: [] }).expect(409);
    expect((await http().get(`/api/users/${who.id}`).set(bearer(admin.token)).expect(200)).body.data.isDeleted).toBe(true);
    await registerUser(app, who.email);
  });

  it('waits while a workspace would be left without an owner', async () => {
    const [who, colleague] = [await join('owner'), await join('colleague')];
    await turnOnTwoSteps(who);
    const workspace = await workspaceOf(who);
    await sql(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'EDITOR')`, [workspace, colleague.id]);
    expect((await status(who)).blockers).toEqual([{ kind: 'ONLY_OWNER', workspace: expect.any(String) }]);
    expect((await ask(who)).status).toBe(409);

    // It came up during the wait: tried again in a week, and they are told.
    await waitIsOver(who);
    const { dueAt } = await status(who);
    expect(new Date(dueAt).getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
    expect(subjects(who).at(-1)).toBe('We could not delete your Lens Music account yet');

    await sql(`UPDATE workspace_members SET role = 'OWNER' WHERE user_id = $1 AND workspace_id = $2`, [colleague.id, workspace]);
    await waitIsOver(who);
    expect(await sql(`SELECT user_id FROM workspace_members WHERE workspace_id = $1`, [workspace])).toEqual([{ user_id: colleague.id }]);
    expect((await sql(`SELECT name, personal_user_id FROM workspaces WHERE id = $1`, [workspace]))[0]).toEqual({
      name: expect.not.stringMatching('Deleted'), personal_user_id: null,
    });
  });

  it('waits for a payout that is on its way', async () => {
    const who = await join('payout');
    await turnOnTwoSteps(who);
    await sql(
      `INSERT INTO payouts (workspace_id, currency, amount_minor, paid_currency, provider, requested_by_id) VALUES ($1, 'USD', 5, 'USD', 'MANUAL', $2)`,
      [await workspaceOf(who), who.id],
    );
    expect((await status(who)).blockers).toEqual([{ kind: 'OPEN_PAYOUT', workspace: expect.any(String) }]);
    await sql(`DELETE FROM payouts WHERE requested_by_id = $1`, [who.id]);
  });

  it('leaves an accepted split paying, for the owner to change alone', async () => {
    const [owner, payee] = [await join('split-owner'), await join('split-payee')];
    await turnOnTwoSteps(payee);
    const [release] = await sql(`INSERT INTO releases (title, workspace_id) VALUES ('Shared', $1) RETURNING id`, [await workspaceOf(owner)]);
    const [track] = await sql(`INSERT INTO tracks (title, release_id, track_number, duration_ms) VALUES ('Shared song', $1, 1, 1000) RETURNING id`, [release.id]);
    const propose = (shares: object[], ownerBasisPoints: number, effectiveFrom: string) =>
      post(`/tracks/${track.id}/splits`, owner, { effectiveFrom, ownerBasisPoints, shares });
    const sheet = (await propose([{ email: payee.email, basisPoints: 4000 }], 6000, '2027-01-01').expect(201)).body.data[0];
    const share = sheet.shares.find(({ email }: { email: string | null }) => email);
    await post(`/splits/${share.id}/answer`, payee, { accept: true }).expect((response) => expect(response.status).toBeLessThan(300));

    expect((await ask(payee)).status).toBe(200);
    await waitIsOver(payee);
    const [kept] = await sql(`SELECT email, status, workspace_id FROM split_shares WHERE id = $1`, [share.id]);
    expect(kept).toMatchObject({ email: `deleted-${payee.id}@deleted.invalid`, status: 'ACCEPTED', workspace_id: expect.any(String) });

    const [changed] = (await propose([{ email: kept.email, basisPoints: 1000 }], 9000, '2027-02-01').expect(201)).body.data;
    expect(changed.status).toBe('ACTIVE');
    expect(mailsTo(kept.email)).toHaveLength(0);
    expect((await propose([], 10000, '2027-03-01').expect(201)).body.data[0].status).toBe('ACTIVE');
    await propose([{ email: 'deleted-x@deleted.invalid', basisPoints: 1000 }], 9000, '2027-04-01').expect(400);
  });
});
