import { INestApplication, Logger } from '@nestjs/common';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { DeliveryPartnerKind, DeliveryStatus, DeliveryType } from '../src/constants/delivery.constants';
import { DeliveryEvent } from '../src/entities/delivery-event.entity';
import { DeliveryPartner } from '../src/entities/delivery-partner.entity';
import { Delivery } from '../src/entities/delivery.entity';
import { InboundFileStatus, PartnerInboundFile } from '../src/entities/partner-inbound-file.entity';
import { PartnerSecrets } from '../src/modules/delivery/adapters/partner-secrets';
import { InboundFilesService } from '../src/modules/delivery/inbound/inbound-files.service';
import { INBOUND_PARSERS, InboundParser } from '../src/modules/delivery/inbound/inbound-parser';
import { parsePartnerXml, UnreadableFileError } from '../src/modules/delivery/inbound/partner-xml';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app';
import { newPrivateKey, startSftpServer, TestSftpServer } from './utils/sftp-server';
import { registerUser } from './utils/users';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';

/** A format made up for this test. No real partner's answer looks like this. */
const madeUpParser: InboundParser = {
  partner: 'made-up',
  parse: ({ content }) => {
    const { Answer: answer } = parsePartnerXml(content) as { Answer?: Record<string, string> };
    if (!answer?.About) throw new UnreadableFileError('The answer names no message');
    return [
      {
        messageId: answer.About,
        status: answer.Result === 'ok' ? 'ACCEPTED' : 'REJECTED',
        message: answer.Reason,
        occurredAt: new Date(answer.At),
        raw: answer,
      },
    ];
  },
};
const answer = (about: string, result = 'ok', reason = '') =>
  `<Answer><About>${about}</About><Result>${result}</Result><Reason>${reason}</Reason><At>2026-12-20T10:00:00Z</At></Answer>`;

describe('Files from partners (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let service: InboundFilesService;
  let server: TestSftpServer;
  let root: string;
  let partner: DeliveryPartner;
  const drop = (name: string, text: string) => writeFileSync(join(root, 'answers', name), text);
  const files = () =>
    dataSource.getRepository(PartnerInboundFile).find({ order: { name: 'ASC', receivedAt: 'ASC' } });

  const addPartner = (slug: string) =>
    dataSource.getRepository(DeliveryPartner).save({
      slug,
      name: slug,
      kind: DeliveryPartnerKind.DDEX_SFTP,
      secretRef: 'PARTNER_TEST_KEY',
      isActive: true,
      config: { host: 'localhost', port: server.port, username: 'lens', hostKey: server.hostKey, ackPath: 'answers' },
    } as DeliveryPartner);

  const addDelivery = async (partnerId: string, messageId: string) => {
    const [{ id: releaseId }] = await dataSource.query(`SELECT id FROM releases LIMIT 1`);
    return dataSource.getRepository(Delivery).save({
      releaseId,
      partnerId,
      messageId,
      type: DeliveryType.INSERT,
      status: DeliveryStatus.SENT,
      idempotencyKey: messageId.padEnd(64, '0'),
      storeIds: [],
    } as unknown as Delivery);
  };
  const statusOf = async ({ id }: Delivery) =>
    (await dataSource.getRepository(Delivery).findOneByOrFail({ id })).status;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    service = app.get(InboundFilesService);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    const { token } = await registerUser(app, 'inbound-artist@example.com');
    await request(app.getHttpServer())
      .post('/api/releases')
      .set({ Authorization: `Bearer ${token}` })
      .send({})
      .expect(201);

    root = mkdtempSync(join(tmpdir(), 'lens-inbound-'));
    mkdirSync(join(root, 'answers', 'archive'), { recursive: true });
    const key = newPrivateKey();
    server = await startSftpServer(root, key);
    const secrets = app.get(PartnerSecrets);
    jest.spyOn(secrets, 'find').mockReturnValue(key);
    jest.spyOn(secrets, 'hostPolicy').mockReturnValue({ hosts: ['localhost'], allowPrivate: true });
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    partner = await addPartner('made-up');
  });
  afterAll(async () => {
    // Other suites share this database.
    await dataSource?.query(`DELETE FROM deliveries WHERE partner_id IN (SELECT id FROM delivery_partners WHERE slug <> 'manual')`);
    await dataSource?.query(`DELETE FROM delivery_partners WHERE slug IN ('made-up', 'someone-else')`);
    await app?.close();
    await server?.close();
    rmSync(root, { recursive: true, force: true });
  });

  it('keeps files as they came until something can read them', async () => {
    const delivery = await addDelivery(partner.id, 'LENS-a-1');
    drop('1.xml', answer('LENS-a-1'));
    await service.run();
    await service.run();
    expect(await files()).toEqual([
      expect.objectContaining({ name: '1.xml', status: InboundFileStatus.RECEIVED }),
    ]);
    const [{ content }] = await dataSource.query(`SELECT content FROM partner_inbound_files`);
    expect(content.toString()).toBe(answer('LENS-a-1'));
    expect(await statusOf(delivery)).toBe(DeliveryStatus.SENT);

    // The partner's reader is added later: the file that waited is read.
    (app.get(INBOUND_PARSERS) as InboundParser[]).push(madeUpParser);
    await service.run();
    expect(await statusOf(delivery)).toBe(DeliveryStatus.ACKNOWLEDGED);
    await service.run();
    const events = await dataSource.getRepository(DeliveryEvent).findBy({ deliveryId: delivery.id });
    expect(events).toEqual([
      expect.objectContaining({
        source: 'ACK_FILE',
        kind: 'ACCEPTED',
        payload: expect.objectContaining({ fileName: '1.xml' }),
      }),
    ]);
  });

  it('records a refusal with the reason, and a changed file as a new one', async () => {
    const delivery = await addDelivery(partner.id, 'LENS-b-1');
    drop('1.xml', answer('LENS-b-1', 'no', 'The cover is too small'));
    await service.run();
    const after = await dataSource.getRepository(Delivery).findOneByOrFail({ id: delivery.id });
    expect(after).toMatchObject({ status: 'FAILED', error: { message: 'The cover is too small' } });
    expect((await files()).map(({ status }) => status)).toEqual(['APPLIED', 'APPLIED']);
  });

  it('never lets one partner speak of a delivery to another', async () => {
    const other = await addPartner('someone-else');
    const delivery = await addDelivery(other.id, 'LENS-c-1');
    await dataSource.getRepository(DeliveryPartner).update(other.id, { isActive: false });
    drop('2.xml', answer('LENS-c-1', 'no', 'Not theirs to say'));
    await service.run();
    expect(await statusOf(delivery)).toBe(DeliveryStatus.SENT);
  });

  it('sets aside a file it cannot read and goes on with the next', async () => {
    const delivery = await addDelivery(partner.id, 'LENS-d-1');
    drop('3.xml', '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><Answer><About>&x;</About></Answer>');
    drop('4.xml', answer('LENS-d-1'));
    await service.run();
    expect(await statusOf(delivery)).toBe(DeliveryStatus.ACKNOWLEDGED);
    const bad = (await files()).find(({ name }) => name === '3.xml');
    expect(bad).toMatchObject({ status: 'UNREADABLE', error: expect.stringContaining('document type') });

    const { token } = await registerUser(app, 'inbound-staff@example.com', ['OPERATIONS']);
    const partners = await request(app.getHttpServer())
      .get('/api/delivery-partners')
      .set({ Authorization: `Bearer ${token}` })
      .expect(200);
    expect(partners.body.data.find((item: { slug: string }) => item.slug === 'made-up').unreadableFiles).toBe(1);
  });
});
