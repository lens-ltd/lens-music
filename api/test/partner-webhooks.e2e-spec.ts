import { INestApplication } from '@nestjs/common';
import { createHmac } from 'crypto';
import { DataSource } from 'typeorm';
import { DeliveryPartnerKind } from '../src/constants/delivery.constants';
import { DeliveryPartner } from '../src/entities/delivery-partner.entity';
import { PartnerWebhookEvent } from '../src/entities/partner-webhook-event.entity';
import {
  isAuthenticWebhook,
  PartnerWebhookService,
} from '../src/modules/delivery/webhooks/partner-webhook.service';
import { createTestApp } from './utils/create-test-app';

/** The check for partner webhooks. No route uses it yet, so it is called directly. */
describe('Partner webhooks (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let service: PartnerWebhookService;
  let partnerId: DeliveryPartner['id'];
  const secret = 'webhook secret for this test';

  const signed = (body: string, at = Date.now()) => {
    const timestamp = String(Math.floor(at / 1000));
    const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    return { secret, rawBody: Buffer.from(body), signature, timestamp };
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    service = app.get(PartnerWebhookService);
    const partners = dataSource.getRepository(DeliveryPartner);
    partnerId = (
      await partners.save(
        partners.create({ slug: 'hooks', name: 'Hooks', kind: DeliveryPartnerKind.REST, config: {} }),
      )
    ).id;
  });
  afterAll(() => app?.close());

  it('accepts only the exact bytes, signed with the secret, within five minutes', () => {
    const now = Date.now();
    const good = signed('{"a": 1}', now);
    expect(isAuthenticWebhook(good, now)).toBe(true);
    for (const bad of [
      { ...good, rawBody: Buffer.from('{"a":1}') },
      { ...good, secret: 'another' },
      { ...good, secret: '' },
      { ...good, signature: good.signature.slice(2) },
      { ...good, signature: 'z'.repeat(64) },
      { ...good, signature: undefined as never },
      // A new time on an old message.
      { ...good, timestamp: String(Number(good.timestamp) + 1) },
      { ...good, timestamp: 'now' },
      signed('{}', now - 6 * 60_000),
      signed('{}', now + 6 * 60_000),
    ]) {
      expect(isAuthenticWebhook(bad, now)).toBe(false);
    }
  });

  it('handles an event once, even when it arrives twice at the same moment', async () => {
    let handled = 0;
    const receive = (eventId = 'evt-1') =>
      service.receive({ ...signed('{}'), partnerId, eventId }, async () => void (handled += 1));
    expect((await Promise.all([receive(), receive()])).sort()).toEqual([false, true]);
    expect(await receive()).toBe(false);
    expect(await receive('evt-2')).toBe(true);
    expect(handled).toBe(2);
  });

  it('lets the partner try again after a failure here', async () => {
    const input = { ...signed('{}'), partnerId, eventId: 'evt-3' };
    await expect(
      service.receive(input, () => Promise.reject(new Error('database is busy'))),
    ).rejects.toThrow('busy');
    expect(await service.receive(input, async () => undefined)).toBe(true);
  });

  it('keeps nothing of a webhook it cannot verify, and forgets old events', async () => {
    const events = dataSource.getRepository(PartnerWebhookEvent);
    const input = { ...signed('{}'), signature: '0'.repeat(64), partnerId, eventId: 'evt-4' };
    await expect(service.receive(input, async () => undefined)).rejects.toThrow('verified');
    expect(await events.countBy({ eventId: 'evt-4' })).toBe(0);

    await events.update({ eventId: 'evt-1' }, { receivedAt: new Date('2026-01-01') });
    await service.forgetOld();
    expect((await events.find({ order: { eventId: 'ASC' } })).map((event) => event.eventId)).toEqual([
      'evt-2',
      'evt-3',
    ]);
  });
});
