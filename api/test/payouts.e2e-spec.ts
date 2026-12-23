import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { LedgerAccountKind, LedgerTransactionKind } from '../src/entities/ledger.entity';
import { open } from '../src/helpers/secret-box.helper';
import { codeForStep, stepAt } from '../src/helpers/totp.helper';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { PAYOUT_PROVIDER, PayoutProvider } from '../src/modules/payouts/payout-provider';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { UUID } from '../src/types/common.types';
import { createTestApp } from './utils/create-test-app';
import { bearer, mailsTo, registerUser, TEST_PASSWORD } from './utils/users';

/** Payouts (MONEY-7) with the manual provider. No money moves. */
describe('Payouts (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let workspace: UUID;
  let people: Record<'owner' | 'finance' | 'other', { id: string; token: string }>;
  type Who = keyof typeof people;

  const post = (path: string, who: Who, body: object = {}) =>
    request(app.getHttpServer()).post(`/api${path}`).set(bearer(people[who].token)).send(body);
  const get = async (path: string, who: Who) =>
    (await request(app.getHttpServer()).get(`/api${path}`).set(bearer(people[who].token)).expect(200)).body.data;

  /** A fresh code: the last one is forgotten, so tests need not wait half a minute. */
  const code = async (who: Who) => {
    const { id } = people[who];
    const [{ secret }] = await dataSource.query(
      `SELECT secret FROM user_mfa WHERE user_id = $1`, [id],
    );
    await dataSource.query(`UPDATE user_mfa SET last_used_step = NULL WHERE user_id = $1`, [id]);
    return codeForStep(open(secret, id), stepAt());
  };
  const turnOnTwoSteps = async (who: Who) => {
    await post('/auth/mfa/setup', who, { currentPassword: TEST_PASSWORD }).expect(200);
    await post('/auth/mfa/confirm', who, { code: await code(who) }).expect(200);
  };
  const ask = async (amountMinor: string, currency = 'USD') =>
    post(`/workspaces/${workspace}/payouts`, 'owner', { currency, amountMinor, code: await code('owner') });
  const latest = async () => (await get(`/workspaces/${workspace}/payouts`, 'owner')).payouts[0];
  const balance = async () =>
    Object.fromEntries(
      (await get(`/workspaces/${workspace}/earnings`, 'owner')).balances.map(
        ({ currency, amountMinor }: { currency: string; amountMinor: string }) => [currency, amountMinor],
      ),
    );

  beforeAll(async () => {
    process.env.PAYOUTS_ENABLED = 'true';
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    people = {
      owner: await registerUser(app, 'payouts-owner@example.com', ['ARTIST', 'FINANCE']),
      finance: await registerUser(app, 'payouts-finance@example.com', ['FINANCE']),
      other: await registerUser(app, 'payouts-other@example.com'),
    };
    [{ id: workspace }] = await dataSource.query(`SELECT id FROM workspaces WHERE personal_user_id = $1`, [people.owner.id]);
    const ledger = app.get(LedgerService);
    await dataSource.transaction(async (manager) => {
      const transaction = await ledger.open(manager, { kind: LedgerTransactionKind.SALES, actorId: people.finance.id as UUID });
      await ledger.write(manager, transaction, [
        { accountId: await ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: workspace }), currency: 'USD', amount: 10_000n },
        { accountId: await ledger.accountOf(manager, { kind: LedgerAccountKind.LENS_REVENUE }), currency: 'USD', amount: -10_000n },
      ]);
    });
  });
  afterAll(async () => {
    delete process.env.PAYOUTS_ENABLED;
    await app?.close();
  });

  it('needs a payout currency and two-step sign-in', async () => {
    const body = { currency: 'USD', amountMinor: '100', code: '000000' };
    await post(`/workspaces/${workspace}/payouts`, 'other', body).expect(404);
    expect((await post(`/workspaces/${workspace}/payouts`, 'owner', body).expect(400)).body.message).toContain('Choose what');
    await request(app.getHttpServer()).patch(`/api/workspaces/${workspace}`).set(bearer(people.owner.token)).send({ payoutCurrency: 'RWF' }).expect(200);
    expect((await post(`/workspaces/${workspace}/payouts`, 'owner', body).expect(400)).body.message).toContain('two-step');
    await turnOnTwoSteps('owner');
    await turnOnTwoSteps('finance');
    await post(`/workspaces/${workspace}/payouts`, 'owner', body).expect(400);
  });

  it('takes one request at a time, within the balance', async () => {
    expect((await ask('10001')).status).toBe(409);
    expect((await ask('1', 'EUR')).status).toBe(409);
    for (const wrong of ['0', '-5', '1.5', '1e3']) expect((await ask(wrong)).status).toBe(400);
    expect((await ask('6000')).status).toBe(201);
    expect((await ask('1000')).status).toBe(409);
    expect(await balance()).toEqual({ USD: '10000' });
  });

  it('is not decided by the person who asked, even with the permission', async () => {
    const { id } = await latest();
    await post(`/payouts/${id}/approve`, 'owner', { code: await code('owner'), rate: '1400' }).expect(403);
    await post(`/payouts/${id}/decline`, 'owner', { reason: 'x' }).expect(403);
    await post(`/payouts/${id}/approve`, 'other', { code: '000000' }).expect(403);
    const list = await get('/payouts?status=REQUESTED', 'owner');
    expect(list.rows.find((row: { id: string }) => row.id === id)).toMatchObject({ isYours: true });
    await expect(
      dataSource.query(`UPDATE payouts SET approved_by_id = requested_by_id WHERE id = $1`, [id]),
    ).rejects.toThrow('CHK_payouts_two_people');
  });

  it('leaves the balance once, at the rate that was typed', async () => {
    const send = jest.spyOn(app.get<PayoutProvider>(PAYOUT_PROVIDER), 'payout');
    const { id } = await latest();
    await post(`/payouts/${id}/approve`, 'finance', { code: await code('finance') }).expect(400);
    await post(`/payouts/${id}/approve`, 'finance', { code: '000000', rate: '1452.35' }).expect(400);
    await post(`/payouts/${id}/paid`, 'finance', { reference: 'B-1' }).expect(409);
    await post(`/payouts/${id}/approve`, 'finance', { code: await code('finance'), rate: '1452.35' }).expect(200);
    await post(`/payouts/${id}/approve`, 'finance', { code: await code('finance'), rate: '1452.35' }).expect(409);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ payoutId: id, recipient: workspace, currency: 'RWF', amountMinor: '87141' });
    expect(await latest()).toMatchObject({ status: 'APPROVED', paidMinor: '87141', paidCurrency: 'RWF' });
    expect(await balance()).toEqual({ USD: '4000', RWF: '0' });
  });

  it('comes back into the balance when it does not arrive', async () => {
    const { id } = await latest();
    await post(`/payouts/${id}/fail`, 'finance', { reason: 'The account number is wrong' }).expect(200);
    expect(await balance()).toEqual({ USD: '10000', RWF: '0' });
    expect(mailsTo('payouts-owner@example.com').at(-1)).toMatchObject({ subject: 'Your payout did not arrive' });
    await post(`/payouts/${id}/fail`, 'finance', { reason: 'x' }).expect(409);
  });

  it('is marked as paid with a reference, or cancelled by the owner before that', async () => {
    expect((await ask('10000')).status).toBe(201);
    const { id } = await latest();
    await post(`/payouts/${id}/approve`, 'finance', { code: await code('finance'), rate: '1' }).expect(200);
    await post(`/workspaces/${workspace}/payouts/${id}/cancel`, 'owner').expect(409);
    await post(`/payouts/${id}/paid`, 'finance', { reference: 'B-20261223' }).expect(200);
    expect(await latest()).toMatchObject({ status: 'PAID', reference: 'B-20261223' });
    expect((await ask('1')).status).toBe(409);
    const [{ sum }] = await dataSource.query(`SELECT sum(amount_minor)::text AS sum FROM ledger_entries WHERE currency = 'RWF'`);
    expect(sum).toBe('0');
  });
});
