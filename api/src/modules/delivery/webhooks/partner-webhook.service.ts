import { Inject, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { DataSource, EntityManager, LessThan } from 'typeorm';
import { PartnerWebhookEvent } from '../../../entities/partner-webhook-event.entity';
import { UUID } from '../../../types/common.types';
import { JOB_QUEUE, JobQueue } from '../../queue/job-queue';

export const WEBHOOK_WINDOW_MS = 5 * 60 * 1000;
export const FORGET_WEBHOOK_EVENTS_JOB = 'webhooks.forget-old';
const KEEP_EVENT_DAYS = 30;

export interface SignedWebhook {
  secret: string;
  /** The bytes as received. Parsed and written again they no longer match. */
  rawBody: Buffer;
  /** HMAC-SHA256 in hex, over `signedContent`. */
  signature: string;
  /** When the partner sent it, in seconds since 1970. */
  timestamp: string;
  /**
   * What the partner signs. The time must be part of it, or an old message
   * could be sent again under a new time. Defaults to `<timestamp>.<body>`.
   */
  signedContent?: (timestamp: string, rawBody: Buffer) => Buffer;
}

const defaultContent = (timestamp: string, rawBody: Buffer): Buffer =>
  Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]);

/** Whether a webhook was signed with the secret, within five minutes of now. */
export function isAuthenticWebhook(webhook: SignedWebhook, now = Date.now()): boolean {
  const { secret, rawBody, signature, timestamp, signedContent = defaultContent } = webhook;
  if (!secret || !/^\d{1,12}$/.test(timestamp ?? '') || !/^[a-f0-9]{64}$/i.test(signature ?? '')) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(signedContent(timestamp, rawBody)).digest();
  const isSigned = timingSafeEqual(expected, Buffer.from(signature, 'hex'));
  return isSigned && Math.abs(now - Number(timestamp) * 1000) <= WEBHOOK_WINDOW_MS;
}

/**
 * The check every partner webhook goes through. No route uses it yet: each
 * partner's route arrives with its adapter, and must be given the raw body.
 */
@Injectable()
export class PartnerWebhookService implements OnModuleInit {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(FORGET_WEBHOOK_EVENTS_JOB, '20 3 * * *', () => this.forgetOld());
  }

  /**
   * Runs `handle` once per event. Returns false for an event seen before. When
   * `handle` fails the event is not kept, so the partner's next try works.
   */
  async receive(
    input: SignedWebhook & { partnerId: UUID; eventId: string },
    handle: (manager: EntityManager) => Promise<void>,
  ): Promise<boolean> {
    if (!isAuthenticWebhook(input) || !input.eventId || input.eventId.length > 255) {
      throw new UnauthorizedException('The webhook could not be verified');
    }
    return this.dataSource.transaction(async (manager) => {
      const added = await manager
        .createQueryBuilder()
        .insert()
        .into(PartnerWebhookEvent)
        .values({ partnerId: input.partnerId, eventId: input.eventId })
        .orIgnore()
        .returning('event_id')
        .execute();
      if (!(added.raw as unknown[]).length) return false;
      await handle(manager);
      return true;
    });
  }

  async forgetOld(): Promise<void> {
    await this.dataSource.getRepository(PartnerWebhookEvent).delete({
      receivedAt: LessThan(new Date(Date.now() - KEEP_EVENT_DAYS * 24 * 3600 * 1000)),
    });
  }
}
