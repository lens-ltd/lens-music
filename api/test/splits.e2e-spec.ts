import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { dsrReport } from './utils/dsr-report';
import { bearer, mailsTo, registerUser } from './utils/users';

/** Royalty splits (MONEY-5): agreed by everyone, then used when sales are posted. */
describe('Splits (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let trackId: string;
  let people: Record<'owner' | 'singer' | 'writer' | 'finance', { id: string; token: string }>;
  const mail = (name: string) => `splits-${name}@example.com`;

  const call = (method: 'get' | 'post' | 'delete', path: string, who: keyof typeof people, body?: object) =>
    request(app.getHttpServer())[method](`/api${path}`).set(bearer(people[who].token)).send(body);
  const propose = (ownerBasisPoints: number, shares: Record<string, number>, effectiveFrom = '2026-11-01') =>
    call('post', `/tracks/${trackId}/splits`, 'owner', {
      effectiveFrom, ownerBasisPoints,
      shares: Object.entries(shares).map(([email, basisPoints]) => ({ email, basisPoints })),
    });
  const waiting = async (who: keyof typeof people) =>
    (await call('get', '/splits', who).expect(200)).body.data.filter(({ status }: { status: string }) => status === 'WAITING');
  const answer = async (who: keyof typeof people, accept = true) =>
    call('post', `/splits/${(await waiting(who))[0].id}/answer`, who, { accept });
  const sheets = async () => (await call('get', `/tracks/${trackId}/splits`, 'owner').expect(200)).body.data;

  /** Posts a report of one 100-dollar sale and returns what each person got from it, in cents. */
  let reports = 0;
  const sell = async (day: string) => {
    const [{ id: partnerId }] = await dataSource.query(`SELECT id FROM delivery_partners LIMIT 1`);
    const content = dsrReport({
      head: { MessageId: `SPLIT-${(reports += 1)}` },
      lines: [{
        ResourceISRC: 'RWSPL2600001', SalesTransactionDate: day,
        AllocatedRevenueInCurrencyOfAccounting: 100, AllocatedNetRevenueInCurrencyOfAccounting: 100,
      }],
    });
    const { body } = await call('post', '/reports', 'finance').field('partnerId', partnerId).attach('file', Buffer.from(content), 'r.tsv');
    await call('post', `/reports/${body.data.id}/post`, 'finance').expect(200);
    const rows = await dataSource.query(
      `SELECT person.email, sum(entry.amount_minor)::int AS cents
         FROM ledger_entries entry JOIN ledger_transactions posted ON posted.id = entry.transaction_id
         JOIN ledger_accounts account ON account.id = entry.account_id
         JOIN workspaces workspace ON workspace.id = account.workspace_id
         JOIN "user" person ON person.id = workspace.personal_user_id
        WHERE posted.report_file_id = $1 GROUP BY 1`,
      [body.data.id],
    );
    return Object.fromEntries(rows.map(({ email, cents }: { email: string; cents: number }) => [email.slice(7, -12), cents]));
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles, seedStores, seedDeliveryRoutes]) await seed(dataSource);
    people = {
      owner: await registerUser(app, mail('owner')),
      singer: await registerUser(app, mail('singer')),
      writer: await registerUser(app, mail('writer'), undefined, { confirmEmail: false }),
      finance: await registerUser(app, mail('finance'), ['FINANCE']),
    };
    const release = await call('post', '/releases', 'owner', {}).expect(201);
    const track = await call('post', '/tracks', 'owner', { title: 'Urukundo', releaseId: release.body.data.id }).expect(201);
    trackId = track.body.data.id;
    await dataSource.query(`UPDATE tracks SET isrc = 'RWSPL2600001' WHERE id = $1`, [trackId]);
    await dataSource.query(`UPDATE releases SET status = 'LIVE' WHERE id = $1`, [release.body.data.id]);
  });
  afterAll(() => app?.close());

  it('takes only shares that add up to exactly 100%, one for each person', async () => {
    await propose(5000, { [mail('singer')]: 4999 }).expect(400);
    await propose(5000, { [mail('singer')]: 5001 }).expect(400);
    await propose(10_000, {}).expect(400);
    await propose(9999.5, { [mail('singer')]: 0.5 }).expect(400);
    await call('post', `/tracks/${trackId}/splits`, 'owner', {
      effectiveFrom: '2026-11-01', ownerBasisPoints: 5000,
      shares: [{ email: mail('singer'), basisPoints: 2500 }, { email: mail('singer').toUpperCase(), basisPoints: 2500 }],
    }).expect(400);
    expect(await sheets()).toEqual([]);
  });

  it('changes nothing until everyone has accepted', async () => {
    await propose(5000, { [mail('singer')]: 3000, [mail('writer')]: 2000 }).expect(201);
    expect(mailsTo(mail('singer')).at(-1)?.html).toContain('30%');
    await (await answer('singer')).body;
    expect((await sheets())[0].status).toBe('WAITING');
    expect(await sell('2026-11-10')).toEqual({ owner: 8500 });
  });

  it('is shown and answered only with the address it was sent to, once that is confirmed', async () => {
    expect(await waiting('finance')).toEqual([]);
    expect(await waiting('writer')).toEqual([]);
    const { id } = (await sheets())[0].shares.find(({ email }: { email: string | null }) => email === mail('writer'));
    await call('post', `/splits/${id}/answer`, 'writer', { accept: true }).expect(404);
    await call('post', `/splits/${id}/answer`, 'singer', { accept: true }).expect(404);
    await dataSource.query(`UPDATE "user" SET email_verified_at = now() WHERE id = $1`, [people.writer.id]);
    expect((await waiting('writer'))[0]).toMatchObject({ trackTitle: 'Urukundo', basisPoints: 2000 });
  });

  it('shares out sales from its first day on, after the share of Lens', async () => {
    expect((await answer('writer')).status).toBe(200);
    expect((await sheets())[0].status).toBe('ACTIVE');
    expect(mailsTo(mail('owner')).at(-1)?.subject).toContain('accepted');
    expect(await sell('2026-11-11')).toEqual({ owner: 4250, singer: 2550, writer: 1700 });
    expect(await sell('2026-10-31')).toEqual({ owner: 8500 });
  });

  it('needs the agreement of someone who would lose their share', async () => {
    const { body } = await propose(6000, { [mail('singer')]: 4000 }, '2026-11-20').expect(201);
    expect(body.data[0].shares).toEqual(
      expect.arrayContaining([expect.objectContaining({ email: mail('writer'), basisPoints: 0, status: 'WAITING' })]),
    );
    expect((await answer('singer')).status).toBe(200);
    expect(await sell('2026-11-21')).toEqual({ owner: 4250, singer: 2550, writer: 1700 });
    expect((await answer('writer', false)).status).toBe(200);
    expect((await sheets())[0].status).toBe('DECLINED');
    expect(await sell('2026-11-22')).toEqual({ owner: 4250, singer: 2550, writer: 1700 });

    await propose(6000, { [mail('singer')]: 4000 }, '2026-11-20').expect(201);
    await answer('singer');
    await answer('writer');
    expect(await sell('2026-11-21')).toEqual({ owner: 5100, singer: 3400 });
    expect(await sell('2026-11-12')).toEqual({ owner: 4250, singer: 2550, writer: 1700 });
  });

  it('can be taken back before everyone has answered, and replaces the one before', async () => {
    await propose(5000, { [mail('singer')]: 5000 }).expect(201);
    await propose(4000, { [mail('singer')]: 6000 }).expect(201);
    expect((await sheets()).slice(0, 2).map(({ status }: { status: string }) => status)).toEqual(['WAITING', 'WITHDRAWN']);
    const [{ id }] = await waiting('singer');
    await call('delete', `/tracks/${trackId}/splits/waiting`, 'owner').expect(200);
    await call('delete', `/tracks/${trackId}/splits/waiting`, 'owner').expect(404);
    await call('post', `/splits/${id}/answer`, 'singer', { accept: true }).expect(409);
  });

  it('shows the payee what they earned, without opening the release to them', async () => {
    const [{ id }] = await dataSource.query(`SELECT id FROM workspaces WHERE personal_user_id = $1`, [people.singer.id]);
    const { body } = await call('get', `/workspaces/${id}/earnings/history`, 'singer').expect(200);
    expect(body.data.rows[0]).toMatchObject({ isOwn: false, kind: 'SALES' });
  });
});
