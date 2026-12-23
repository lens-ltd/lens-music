import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DeliveryStatus, DeliveryType } from '../src/constants/delivery.constants';
import { ReleaseStatus } from '../src/constants/release.constants';
import { ReleaseDeliveryStatus } from '../src/constants/store.constants';
import { Delivery } from '../src/entities/delivery.entity';
import { Release } from '../src/entities/release.entity';
import { ReleaseStore } from '../src/entities/release-store.entity';
import { Store } from '../src/entities/store.entity';
import { OldPackagesService } from '../src/modules/delivery/packaging/old-packages.service';
import { PACKAGE_STORAGE, PackageStorage } from '../src/modules/delivery/packaging/package-storage';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { registerUser } from './utils/users';

/**
 * Delivery against a real database, with jobs run inline. The test
 * environment has no DDEX party id, so a delivery is built up to the point
 * where it finds that out: enough to check routing, the queue, the status
 * rules, idempotency and who may see what.
 */
describe('Delivery (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artistToken: string;
  let adminToken: string;
  let releaseId: string;

  const http = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const register = async (email: string, roleNames?: string[]): Promise<string> =>
    (await registerUser(app, email, roleNames)).token;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles, seedStores, seedDeliveryRoutes]) {
      await seed(dataSource);
    }
    artistToken = await register('delivery-artist@example.com');
    adminToken = await register('delivery-admin@example.com', ['OPERATIONS']);

    const created = await http().post('/api/releases').set(as(artistToken)).send({}).expect(201);
    releaseId = created.body.data.id;
    // An approved release with two stores, set up directly: review has its own tests.
    const stores = await dataSource.getRepository(Store).find({ order: { sortOrder: 'ASC' }, take: 2 });
    await dataSource.getRepository(ReleaseStore).delete({ releaseId });
    await dataSource
      .getRepository(ReleaseStore)
      .save(stores.map((store) => ({ releaseId, storeId: store.id })));
    await dataSource.getRepository(Release).update(releaseId, { status: ReleaseStatus.APPROVED });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('keeps the delivery pages for staff', async () => {
    await http().get('/api/deliveries').expect(401);
    await http().get('/api/deliveries').set(as(artistToken)).expect(403);
    await http().get('/api/delivery-partners').set(as(artistToken)).expect(403);
    await http().post(`/api/releases/${releaseId}/deliver`).set(as(artistToken)).expect(403);

    const partners = await http().get('/api/delivery-partners').set(as(adminToken)).expect(200);
    expect(partners.body.data).toEqual([
      expect.objectContaining({ slug: 'manual', kind: 'MANUAL', isSandbox: true, isDeliverable: true }),
    ]);
    expect(partners.body.data[0].stores.length).toBeGreaterThan(2);
  });

  it('says what stops a release from being delivered', async () => {
    const response = await http()
      .get(`/api/releases/${releaseId}/delivery/blockers`)
      .set(as(adminToken))
      .expect(200);
    const codes = response.body.data.map((issue: { code: string }) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(['sender.dpidMissing', 'upc.missing', 'tracks.missing']));
  });

  it('queues one delivery per partner and never moves a failed release back', async () => {
    const response = await http()
      .post(`/api/releases/${releaseId}/deliver`)
      .set(as(adminToken))
      .expect(200);
    expect(response.body.data).toHaveLength(1);

    const delivery = await dataSource
      .getRepository(Delivery)
      .findOneByOrFail({ id: response.body.data[0].id });
    expect(delivery.type).toBe(DeliveryType.INSERT);
    expect(delivery.storeIds).toHaveLength(2);
    expect(delivery.attempt).toBe(1);
    // Nothing can be built without a party id, a UPC or tracks: it stops and waits.
    expect(delivery.status).toBe(DeliveryStatus.FAILED);
    expect(delivery.error?.stage).toBe('validation');
    expect(delivery.error?.details?.join(' ')).toContain('DDEX_SENDER_DPID');
    expect(delivery.packageKey).toBeNull();
    expect(delivery.sentAt).toBeNull();

    const release = await dataSource.getRepository(Release).findOneByOrFail({ id: releaseId });
    expect(release.status).toBe(ReleaseStatus.DELIVERING);
    const stores = await dataSource.getRepository(ReleaseStore).findBy({ releaseId });
    expect(stores.map((store) => store.deliveryStatus)).toEqual([
      ReleaseDeliveryStatus.FAILED,
      ReleaseDeliveryStatus.FAILED,
    ]);
    // Generating a message is not sending it.
    expect(stores.every((store) => !store.ddexMessageSentAt)).toBe(true);

    const detail = await http().get(`/api/deliveries/${delivery.id}`).set(as(adminToken)).expect(200);
    expect(detail.body.data.events.map((event: { kind: string }) => event.kind)).toEqual([
      'QUEUED',
      'BUILDING',
      'FAILED',
    ]);
    expect(detail.body.data.hasPackage).toBe(false);
  });

  it('tries the same delivery again instead of making a second one', async () => {
    const again = await http()
      .post(`/api/releases/${releaseId}/deliver`)
      .set(as(adminToken))
      .expect(200);
    const deliveries = await dataSource.getRepository(Delivery).findBy({ releaseId });
    expect(deliveries).toHaveLength(1);
    expect(again.body.data[0].id).toBe(deliveries[0].id);
    expect(deliveries[0].attempt).toBe(2);

    await http().post(`/api/deliveries/${deliveries[0].id}/retry`).set(as(adminToken)).expect(200);
    const retried = await dataSource.getRepository(Delivery).findOneByOrFail({ id: deliveries[0].id });
    expect(retried.attempt).toBe(3);
    expect(retried.status).toBe(DeliveryStatus.FAILED);
  });

  it('refuses a result, a download and an upload mark for a delivery that was not sent', async () => {
    const [delivery] = await dataSource.getRepository(Delivery).findBy({ releaseId });
    await http()
      .post(`/api/deliveries/${delivery.id}/status`)
      .set(as(adminToken))
      .send({ status: 'LIVE' })
      .expect(409);
    await http().post(`/api/deliveries/${delivery.id}/mark-sent`).set(as(adminToken)).expect(409);
    await http().get(`/api/deliveries/${delivery.id}/package`).set(as(adminToken)).expect(404);
  });

  it('shows the owner one line per store, without the recipient or its words', async () => {
    const response = await http()
      .get(`/api/releases/${releaseId}/delivery`)
      .set(as(artistToken))
      .expect(200);
    const view = response.body.data;
    expect(view.stores).toHaveLength(2);
    expect(view.stores[0]).toEqual(
      expect.objectContaining({ state: 'NEEDS_ATTENTION', storeUrl: null }),
    );
    expect(view.stores[0]).not.toHaveProperty('message');
    expect(view.stores[0]).not.toHaveProperty('deliveryStatus');
    expect(view).not.toHaveProperty('deliveries');
    expect(JSON.stringify(view)).not.toMatch(/manual|DDEX|DPID/i);
    expect(view.takedown.canRequest).toBe(false);

    const staff = await http()
      .get(`/api/releases/${releaseId}/delivery`)
      .set(as(adminToken))
      .expect(200);
    expect(staff.body.data.deliveries).toHaveLength(1);
    expect(staff.body.data.stores[0].message).toContain('cannot be delivered');
  });

  it('removes a package after 90 days, unless it still waits to be uploaded', async () => {
    const deliveries = dataSource.getRepository(Delivery);
    const [delivery] = await deliveries.findBy({ releaseId });
    const storage = app.get<PackageStorage>(PACKAGE_STORAGE);
    const remove = jest.spyOn(storage, 'remove').mockResolvedValue(undefined);
    const builtDaysAgo = async (days: number) => {
      await dataSource.query(`DELETE FROM "delivery_events" WHERE "delivery_id" = $1 AND "kind" = 'PACKAGE_READY'`, [delivery.id]);
      await dataSource.query(
        `INSERT INTO "delivery_events" ("delivery_id", "source", "kind", "occurred_at")
         VALUES ($1, 'SYSTEM', 'PACKAGE_READY', now() - make_interval(days => $2))`,
        [delivery.id, days],
      );
    };
    const keyAfterRun = async () => {
      await app.get(OldPackagesService).removeOld();
      return (await deliveries.findOneByOrFail({ id: delivery.id })).packageKey;
    };
    try {
      await deliveries.update(delivery.id, { packageKey: 'deliveries/a.zip', status: DeliveryStatus.SENT });
      await builtDaysAgo(89);
      expect(await keyAfterRun()).toBe('deliveries/a.zip');
      await builtDaysAgo(91);
      await deliveries.update(delivery.id, { status: DeliveryStatus.SENDING });
      expect(await keyAfterRun()).toBe('deliveries/a.zip');
      expect(remove).not.toHaveBeenCalled();
      await deliveries.update(delivery.id, { status: DeliveryStatus.SENT });
      expect(await keyAfterRun()).toBeNull();
      expect(remove).toHaveBeenCalledWith('deliveries/a.zip');
    } finally {
      remove.mockRestore();
      await deliveries.update(delivery.id, { packageKey: null as never, status: delivery.status });
      await dataSource.query(`DELETE FROM "delivery_events" WHERE "delivery_id" = $1 AND "kind" = 'PACKAGE_READY'`, [delivery.id]);
    }
  });

  it('only takes down a release that is delivered or live', async () => {
    await http()
      .post(`/api/releases/${releaseId}/takedown-request`)
      .set(as(artistToken))
      .send({ reason: 'Wrong master' })
      .expect(409);

    await dataSource.getRepository(Release).update(releaseId, { status: ReleaseStatus.LIVE });
    await http()
      .post(`/api/releases/${releaseId}/takedown-request`)
      .set(as(artistToken))
      .send({ reason: 'Wrong master' })
      .expect(200);
    // The artist cannot approve their own request; operations can.
    await http()
      .post(`/api/releases/${releaseId}/takedown-request/approve`)
      .set(as(artistToken))
      .expect(403);
    const requests = await http()
      .get('/api/deliveries/takedown-requests')
      .set(as(adminToken))
      .expect(200);
    expect(requests.body.data).toEqual([
      expect.objectContaining({ releaseId, reason: 'Wrong master' }),
    ]);

    await http()
      .post(`/api/releases/${releaseId}/takedown-request/approve`)
      .set(as(adminToken))
      .expect(200);
    const release = await dataSource.getRepository(Release).findOneByOrFail({ id: releaseId });
    // No store was ever reached, so there is nothing to take down anywhere.
    expect(release.status).toBe(ReleaseStatus.TAKENDOWN);
  });

  it('keeps every status change of the release, whoever or whatever made it', async () => {
    const history = await http().get(`/api/releases/${releaseId}/history`).set(as(artistToken)).expect(200);
    const steps: Array<{ from: string; to: string; actor: { id: string } | null }> = history.body.data;
    // The move to LIVE in between was made by this test straight in the database.
    expect(steps.map(({ from, to }) => `${from}>${to}`).reverse()).toEqual([
      'APPROVED>DELIVERING',
      'LIVE>TAKEDOWN_REQUESTED',
      'TAKEDOWN_REQUESTED>TAKENDOWN',
    ]);
    expect(steps[0].actor).not.toBeNull();
  });

  it('adds a partner in test mode and only ever takes the name of a credential', async () => {
    const partner = { slug: 'north-stores', name: 'North Stores', kind: 'DDEX_SFTP' };
    const add = (token: string, extra: object = {}) =>
      http().post('/api/delivery-partners').set(as(token)).send({ ...partner, ...extra });

    await add(artistToken).expect(403);
    // Neither a key nor another secret of the API can be named.
    for (const secretRef of ['-----BEGIN KEY-----', 'JWT_SECRET', 'partner_key', 'PARTNER_']) {
      await add(adminToken, { secretRef }).expect(400);
    }
    const created = await add(adminToken, { secretRef: 'PARTNER_NORTH_KEY' }).expect(201);
    await add(adminToken).expect(409);

    const find = async () =>
      (await http().get('/api/delivery-partners').set(as(adminToken)).expect(200)).body.data.find(
        (item: { slug: string }) => item.slug === partner.slug,
      );
    expect(await find()).toEqual(
      expect.objectContaining({ secretRef: 'PARTNER_NORTH_KEY', isSandbox: true, stores: [] }),
    );

    const url = `/api/delivery-partners/${created.body.data.id}`;
    const connect = (connection: object, status: number) =>
      http().patch(url).set(as(adminToken)).send({ connection }).expect(status);
    const hostKey = `SHA256:${'a'.repeat(43)}`;
    await connect({ host: 'sftp.north.example', port: 2222, username: 'lens', hostKey }, 200);
    // One field at a time leaves the others; an empty one is cleared.
    await connect({ basePath: 'in/lens', username: '' }, 200);
    expect((await find()).connection).toEqual({
      host: 'sftp.north.example',
      port: 2222,
      username: null,
      basePath: 'in/lens',
      ackPath: null,
      hostKey,
      baseUrl: null,
    });
    for (const wrong of [
      { host: '10.0.0.1:22' },
      { host: 'localhost' },
      { port: 0 },
      { basePath: '../etc' },
      { hostKey: 'MD5:aa' },
      { baseUrl: 'http://api.north.example' },
      { baseUrl: 'https://user:pass@api.north.example' },
    ]) {
      await connect(wrong, 400);
    }

    await http().patch(url).set(as(adminToken)).send({ secretRef: 'DB_PASSWORD' }).expect(400);
    await http().patch(url).set(as(adminToken)).send({ secretRef: '' }).expect(200);
    expect((await find()).secretRef).toBeNull();
  });
});
