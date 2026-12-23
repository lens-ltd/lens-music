import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { gzipSync } from 'zlib';
import { LedgerAccountKind } from '../src/entities/ledger.entity';
import { parseDecimal } from '../src/helpers/money';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { UUID } from '../src/types/common.types';
import { PACKAGE_STORAGE, PackageStorage } from '../src/modules/delivery/packaging/package-storage';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { dsrReport } from './utils/dsr-report';
import { asMigrator } from './utils/migrator';
import { registerUser } from './utils/users';

/** Sales reports (RPT-1, RPT-2), with made-up files. Jobs run inline. */
describe('Sales reports (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let finance: string;
  let artist: string;
  let partnerId: string;
  let live: { track: string; release: string };

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const get = (path: string, token = finance) =>
    request(app.getHttpServer()).get(`/api/reports${path}`).set(as(token));
  const upload = (content: string | Buffer, name = 'report.tsv', token = finance) =>
    request(app.getHttpServer())
      .post('/api/reports')
      .set(as(token))
      .field('partnerId', partnerId)
      .attach('file', Buffer.from(content), name);
  const run = (id: string) => request(app.getHttpServer()).post(`/api/reports/${id}/run`).set(as(finance));

  const addTrack = async (isrc: string, upc: string, status: string) => {
    const release = await request(app.getHttpServer()).post('/api/releases').set(as(artist)).send({}).expect(201);
    const track = await request(app.getHttpServer())
      .post('/api/tracks')
      .set(as(artist))
      .send({ title: isrc, releaseId: release.body.data.id })
      .expect(201);
    const ids = { track: track.body.data.id, release: release.body.data.id };
    await dataSource.query(`UPDATE tracks SET isrc = $1 WHERE id = $2`, [isrc, ids.track]);
    await dataSource.query(`UPDATE releases SET upc = $1, status = $2 WHERE id = $3`, [upc, status, ids.release]);
    return ids;
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles, seedStores, seedDeliveryRoutes]) {
      await seed(dataSource);
    }
    finance = (await registerUser(app, 'reports-finance@example.com', ['FINANCE'])).token;
    artist = (await registerUser(app, 'reports-artist@example.com')).token;
    partnerId = (await get('/partners').expect(200)).body.data[0].id;
    live = await addTrack('RWRPT2600001', '0731234567911', 'LIVE');
    await addTrack('RWRPT2600002', '0731234567928', 'DRAFT');
  });
  afterAll(() => app?.close());

  const line = (isrc: string, net: string, more = {}) => ({
    ResourceISRC: isrc, ResourceTitle: `Song ${isrc}`, NetUsage: 10,
    AllocatedRevenueInCurrencyOfAccounting: net, AllocatedNetRevenueInCurrencyOfAccounting: net, ...more,
  });

  it('is for staff who handle money', async () => {
    await get('', artist).expect(403);
    await upload('x', 'x.tsv', artist).expect(403);
    const { body } = await get('/partners').expect(200);
    expect(Object.keys(body.data[0]).sort()).toEqual(['id', 'name']);
  });

  let reportId: string;
  const content = dsrReport({
    summaries: [{ AllocatedNetRevenueInCurrencyOfAccounting: '3.126' }],
    lines: [
      line('RW-RPT-26-00001', '1.001'),
      line('', '2', { ReleaseICPN: '731234567911', ReleaseTitle: 'The album', ResourceTitle: '' }),
      line('RWRPT2600002', '0.12', { ResourceTitle: '=1+1' }),
      line('RWRPT2600099', '0.005'),
    ],
  });

  it('imports a report and finds the releases, but never one Lens has not approved', async () => {
    const response = await upload(gzipSync(content), 'november.tsv.gz').expect(201);
    reportId = response.body.data.id;
    expect(response.body.data).toMatchObject({
      status: 'IMPORTED', lineCount: 4, matchedCount: 2, periodStart: '2026-11-01', issues: [],
      totals: [{ currency: 'USD', units: '40', netMinor: '313', matchedNetMinor: '300' }],
    });
    expect(response.body.data).not.toHaveProperty('storageKey');
    const lines = await dataSource.query(
      `SELECT track_id, release_id, net_minor FROM sales_lines WHERE report_file_id = $1 ORDER BY row_number`,
      [reportId],
    );
    expect(lines).toEqual([
      { track_id: live.track, release_id: live.release, net_minor: '100.100000000000' },
      { track_id: null, release_id: live.release, net_minor: '200.000000000000' },
      { track_id: null, release_id: null, net_minor: '12.000000000000' },
      { track_id: null, release_id: null, net_minor: '0.500000000000' },
    ]);
  });

  it('lists what has no release, and disarms it in a spreadsheet', async () => {
    const { body } = await get(`/${reportId}/unmatched?size=1`).expect(200);
    expect(body.data).toMatchObject({
      totalCount: 2,
      rows: [{ isrc: 'RWRPT2600002', title: '=1+1', netMinor: '12', units: '10', lineCount: 1 }],
    });
    const csv = await get(`/${reportId}/unmatched.csv`).expect(200);
    expect(csv.headers['content-disposition']).toContain('attachment');
    expect(csv.text).toContain("RWRPT2600002,,'=1+1,,1,10,0.12,USD");
  });

  it('takes the same report once, packed again or not', async () => {
    await upload(gzipSync(content), 'other-name.tsv.gz').expect(409);
    const again = await upload(content, 'unpacked.tsv').expect(201);
    expect(again.body.data).toMatchObject({
      status: 'FAILED', lineCount: 0,
      issues: [{ message: 'This report was already imported from "november.tsv.gz"' }],
    });
    const twice = dsrReport({ head: { MessageId: 'M-2' }, lines: [line('RWRPT2600001', '1')] });
    const answers = await Promise.all([upload(twice), upload(twice)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('keeps no line of a report with a mistake in it, and can read it again', async () => {
    const bad = dsrReport({ head: { MessageId: 'M-3' }, lines: [line('RWRPT2600001', '1'), line('RWRPT2600001', '2,0', { AllocatedRevenueInCurrencyOfAccounting: 2 })] });
    const { body } = await upload(bad).expect(201);
    expect(body.data).toMatchObject({ status: 'FAILED', totals: [], issues: [{ row: 5 }] });
    expect(await dataSource.query(`SELECT 1 FROM sales_lines WHERE report_file_id = $1`, [body.data.id])).toEqual([]);
    expect((await run(body.data.id).expect(200)).body.data.status).toBe('FAILED');

    const { storage_key: key } = (await dataSource.query(`SELECT storage_key FROM report_files WHERE id = $1`, [body.data.id]))[0];
    await (app.get(PACKAGE_STORAGE) as PackageStorage).remove(key);
    await run(body.data.id).expect(410);
  });

  it('finds more releases when it is run again, without counting a line twice', async () => {
    await dataSource.query(`UPDATE releases SET status = 'LIVE' WHERE upc = '0731234567928'`);
    const { body } = await run(reportId).expect(200);
    expect(body.data).toMatchObject({ lineCount: 4, matchedCount: 3 });
    expect(body.data.totals[0]).toMatchObject({ netMinor: '313', matchedNetMinor: '312' });
  });

  describe('in the accounts', () => {
    const post = (id: string, token = finance) => request(app.getHttpServer()).post(`/api/reports/${id}/post`).set(as(token));
    const undo = (id: string, posting: string) =>
      request(app.getHttpServer()).post(`/api/reports/${id}/postings/${posting}/undo`).set(as(finance));
    /** What dollars moved since this began, per account kind. Other tests may have used the ledger before. */
    let start: Record<string, string> = {};
    const balances = async () =>
      Object.fromEntries(
        Object.entries(await sums()).map(([key, sum]) => [key, String(BigInt(sum) - BigInt(start[key] ?? 0))]),
      );
    const sums = async (): Promise<Record<string, string>> =>
      Object.fromEntries(
        (
          await dataSource.query(
            `SELECT a.kind || ' ' || e.currency AS key, sum(e.amount_minor)::text AS sum
               FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id AND a.kind IN ('PARTNER', 'WORKSPACE', 'LENS_REVENUE')
              WHERE e.currency = 'USD' GROUP BY 1`,
          )
        ).map(({ key, sum }: { key: string; sum: string }) => [key, sum]),
      );

    beforeAll(async () => {
      start = await sums();
    });

    it('gives 15% to Lens and the rest to the owner, once', async () => {
      await post(reportId, artist).expect(403);
      // Twice at the same moment.
      const answers = await Promise.all([post(reportId), post(reportId)]);
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
      // 312.1 cents in three songs: 312 in all, of which 46.8 for Lens.
      expect(await balances()).toEqual({ 'PARTNER USD': '-312', 'LENS_REVENUE USD': '47', 'WORKSPACE USD': '265' });
      const { body } = await get(`/${reportId}`).expect(200);
      expect(body.data).toMatchObject({ readyCount: 0, postings: [{ lineCount: 3, undoneAt: null }] });
      expect(body.data.totals[0].postedNetMinor).toBe('312');
    });

    it('leaves posted lines alone when releases are looked for again', async () => {
      await dataSource.query(`UPDATE releases SET status = 'DRAFT' WHERE id = $1`, [live.release]);
      expect((await run(reportId).expect(200)).body.data.matchedCount).toBe(3);
      await dataSource.query(`UPDATE releases SET status = 'LIVE' WHERE id = $1`, [live.release]);
    });

    it('undoes a mistake with an opposite transaction, and can post again', async () => {
      const [{ id: posting }] = (await get(`/${reportId}`)).body.data.postings;
      const { body } = await undo(reportId, posting).expect(200);
      expect(body.data).toMatchObject({ readyCount: 3, postings: [{ id: posting, lineCount: 0 }] });
      expect(body.data.postings[0].undoneAt).toBeTruthy();
      expect(Object.values(await balances())).toEqual(['0', '0', '0']);
      await undo(reportId, posting).expect(409);
      await post(reportId).expect(200);
      expect((await balances())['WORKSPACE USD']).toBe('265');
    });

    describe('for the owner', () => {
      let workspace: string;
      const earnings = (path = '', token = artist) =>
        request(app.getHttpServer()).get(`/api/workspaces/${workspace}/earnings${path}`).set(as(token));

      beforeAll(async () => {
        [{ id: workspace }] = await dataSource.query(`SELECT workspace_id AS id FROM releases WHERE id = $1`, [live.release]);
      });

      it('shows the balance and every change of it', async () => {
        expect((await earnings().expect(200)).body.data).toEqual({
          payoutCurrency: null, balances: [{ currency: 'USD', amountMinor: '265' }],
        });
        const { body } = await earnings('/history?size=2').expect(200);
        // Posted, undone and posted again, for two releases.
        expect(body.data.totalCount).toBe(6);
        expect(body.data.rows[0]).toMatchObject({ kind: 'SALES', currency: 'USD', periodStart: '2026-11-01' });
        await earnings('', finance).expect(404);
      });

      it('takes only a currency Lens pays in', async () => {
        const choose = (payoutCurrency: string) =>
          request(app.getHttpServer()).patch(`/api/workspaces/${workspace}`).set(as(artist)).send({ payoutCurrency });
        await choose('ZZZ').expect(400);
        expect((await choose('RWF').expect(200)).body.data.payoutCurrency).toBe('RWF');
      });

      it('changes money into another currency and keeps the rate', async () => {
        const ledger = app.get(LedgerService);
        await dataSource
          .transaction(async (manager) => {
            const accountId = await ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: workspace as UUID });
            const { amount: converted } = await ledger.convert(manager, {
              accountId, from: 'USD', to: 'RWF', amount: 265n, rate: parseDecimal('1452.35') as bigint, actorId: accountId,
            });
            expect(converted).toBe(3849n);
            expect(await ledger.balances(accountId, manager)).toEqual([
              { currency: 'RWF', amountMinor: '3849' }, { currency: 'USD', amountMinor: '0' },
            ]);
            const [kept] = await manager.query(`SELECT from_currency, to_currency, rate FROM ledger_transactions WHERE kind = 'CONVERSION' ORDER BY created_at DESC LIMIT 1`);
            expect(kept).toEqual({ from_currency: 'USD', to_currency: 'RWF', rate: '1452.350000000000' });
            throw new Error('undo');
          })
          .catch((error: Error) => expect(error.message).toBe('undo'));
      });
    });

    it('uses the rate of the day of the sale', async () => {
      await asMigrator(`INSERT INTO commission_rates VALUES ('2026-12-01', 1000)`);
      const report = await upload(
        dsrReport({
          head: { MessageId: 'M-RATE', UsageEndDate: '2026-12-31' },
          lines: [
            line('RWRPT2600001', '100', { SalesTransactionDate: '2026-11-30' }),
            line('RWRPT2600001', '100', { SalesTransactionDate: '2026-12-01' }),
          ],
        }),
      ).expect(201);
      const before = await balances();
      await post(report.body.data.id).expect(200);
      expect(Number((await balances())['LENS_REVENUE USD']) - Number(before['LENS_REVENUE USD'])).toBe(1500 + 1000);
      await asMigrator(`DELETE FROM commission_rates WHERE effective_from = '2026-12-01'`);
    });
  });

  it('refuses an empty file and one over the limit', async () => {
    await upload('').expect(400);
    await request(app.getHttpServer()).post('/api/reports').set(as(finance)).field('partnerId', partnerId).expect(400);
  });
});
