import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource, In, QueryFailedError } from 'typeorm';
import { errorText } from '../../common/safe-log';
import {
  DELIVERY_JOB,
  DeliveryEventSource,
  DeliveryStatus,
  DeliveryType,
} from '../../constants/delivery.constants';
import { ReleaseDeliveryStatus } from '../../constants/store.constants';
import { Delivery, DeliveryError } from '../../entities/delivery.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { UUID } from '../../types/common.types';
import { describeError, JOB_QUEUE, JobQueue, retryDelayAfter } from '../queue/job-queue';
import { AdapterRegistry } from './adapters/adapter.registry';
import {
  DeliveryAdapter,
  DeliveryBlockedError,
  DeliveryContext,
  DeliveryReceipt,
} from './adapters/delivery-adapter.interface';
import { DeliveryStatusService, recordDeliveryEvent } from './delivery-status.service';
import { DeliveryService } from './delivery.service';
import { PACKAGE_STORAGE, PackageStorage } from './packaging/package-storage';

const send = (
  adapter: DeliveryAdapter,
  context: DeliveryContext,
): Promise<DeliveryReceipt> => {
  switch (context.delivery.type) {
    case DeliveryType.TAKEDOWN:
      return adapter.takedown(context);
    case DeliveryType.UPDATE:
      return adapter.update(context);
    default:
      return adapter.deliver(context);
  }
};

/**
 * The queue worker (DLV-9): build, send, record. A delivery the release or
 * the setup makes impossible fails at once and waits for an admin; anything
 * else is tried again by the queue after 1, 5 and 30 minutes, then 4 hours.
 */
@Injectable()
export class DeliveryProcessor implements OnModuleInit {
  private readonly logger = new Logger(DeliveryProcessor.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly service: DeliveryService,
    private readonly statuses: DeliveryStatusService,
    private readonly registry: AdapterRegistry,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(PACKAGE_STORAGE) private readonly storage: PackageStorage,
  ) {}

  onModuleInit() {
    this.queue.register<{ deliveryId: UUID }>(DELIVERY_JOB, (payload, context) =>
      this.run(payload.deliveryId, context.attempt),
    );
  }

  /** Takes a queued delivery; a second worker, or a late duplicate job, gets nothing. */
  private async claim(deliveryId: UUID): Promise<Delivery | null> {
    const claimed = await this.dataSource
      .createQueryBuilder()
      .update(Delivery)
      .set({ status: DeliveryStatus.BUILDING, attempt: () => 'attempt + 1', error: null })
      .where('id = :deliveryId AND status = :status', {
        deliveryId,
        status: DeliveryStatus.QUEUED,
      })
      .execute();
    if (!claimed.affected) return null;
    return this.dataSource.getRepository(Delivery).findOne({
      where: { id: deliveryId },
      relations: { partner: true },
    });
  }

  async run(deliveryId: UUID, jobAttempt: number): Promise<void> {
    const delivery = await this.claim(deliveryId);
    if (!delivery) return;
    await recordDeliveryEvent(this.dataSource.manager, {
      deliveryId,
      source: DeliveryEventSource.SYSTEM,
      kind: 'BUILDING',
      message: `Attempt ${delivery.attempt}`,
    });

    try {
      if (delivery.type !== DeliveryType.TAKEDOWN) {
        await this.service.ensureCodes(delivery.releaseId);
      }
      const { context, data } = await this.service.buildContext(delivery);
      const adapter = this.registry.resolve(delivery.partner);
      const issues = await adapter.validate(context);
      if (issues.length > 0) {
        throw new DeliveryBlockedError(
          'The release cannot be delivered yet',
          'validation',
          issues.map((issue) => issue.message),
        );
      }
      const receipt = await send(adapter, context);
      await this.finish(delivery, receipt, this.service.currentKey(delivery, data, context.deals));
      if (receipt.updates?.length) {
        await this.statuses.apply(
          receipt.updates.map((update) => ({ ...update, deliveryId })),
          DeliveryEventSource.SYSTEM,
        );
      }
    } catch (error) {
      const retry = await this.fail(delivery, error, jobAttempt);
      // Thrown again so the queue schedules the next attempt.
      if (retry) throw error;
    }
  }

  private async finish(delivery: Delivery, receipt: DeliveryReceipt, key: string): Promise<void> {
    let replaced: string | undefined;
    const kept = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Delivery);
      const current = await repository.findOne({
        where: { id: delivery.id },
        lock: { mode: 'pessimistic_write' },
      });
      // Cancelled while it was being built: what was built is not used.
      if (!current || current.status !== DeliveryStatus.BUILDING) return false;

      replaced = current.packageKey ?? undefined;
      // The key now says what was really built (codes may have been assigned on the way).
      const taken = await repository.findOne({ where: { idempotencyKey: key } });
      await repository.update(delivery.id, {
        status: DeliveryStatus.SENDING,
        messageId: receipt.messageId,
        batchId: receipt.batchId,
        partnerReleaseId: receipt.partnerReleaseId ?? current.partnerReleaseId,
        packageKey: receipt.packageKey,
        packageSizeBytes: receipt.packageSizeBytes,
        ...(taken ? {} : { idempotencyKey: key }),
      });
      Object.assign(delivery, {
        status: DeliveryStatus.SENDING,
        messageId: receipt.messageId,
        packageKey: receipt.packageKey,
      });
      await recordDeliveryEvent(manager, {
        deliveryId: delivery.id,
        source: DeliveryEventSource.SYSTEM,
        kind: receipt.sent ? 'SENDING' : 'PACKAGE_READY',
        message: receipt.sent
          ? undefined
          : 'The package is built and waits to be uploaded to the recipient',
        payload: {
          messageId: receipt.messageId,
          batchId: receipt.batchId,
          packageSizeBytes: receipt.packageSizeBytes,
        },
      });
      if (receipt.sent) {
        await this.service.recordSent(manager, delivery, DeliveryEventSource.SYSTEM);
      }
      return true;
    });

    if (!kept && receipt.packageKey) await this.storage.remove(receipt.packageKey);
    // Built again: the package of the attempt before is of no more use.
    if (kept && replaced && replaced !== receipt.packageKey) {
      await this.storage.remove(replaced).catch((error) => {
        this.logger.warn(`Could not remove a replaced package: ${describeError(error)}`);
      });
    }
  }

  /** Records the failure. Returns true when the queue should try again. */
  private async fail(delivery: Delivery, error: unknown, jobAttempt: number): Promise<boolean> {
    const blocked = error instanceof DeliveryBlockedError;
    const retry = !blocked && retryDelayAfter(jobAttempt) !== null;
    const failure: DeliveryError = {
      // Shown on the delivery and to the artist; a database error is for the log only.
      message: error instanceof QueryFailedError ? 'Something went wrong while the delivery was prepared' : describeError(error),
      stage: blocked ? error.stage : 'sending',
      details: blocked ? error.details.slice(0, 50) : undefined,
    };
    this.logger.warn(
      `Delivery ${delivery.id} attempt ${delivery.attempt} failed (${failure.stage}): ${errorText(error)}`,
    );

    await this.dataSource.transaction(async (manager) => {
      const current = await manager.getRepository(Delivery).findOne({
        where: { id: delivery.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!current || current.status === DeliveryStatus.CANCELLED) return;

      await manager.getRepository(Delivery).update(delivery.id, {
        status: retry ? DeliveryStatus.QUEUED : DeliveryStatus.FAILED,
        error: failure,
      });
      await recordDeliveryEvent(manager, {
        deliveryId: delivery.id,
        source: DeliveryEventSource.SYSTEM,
        kind: retry ? 'ATTEMPT_FAILED' : 'FAILED',
        message: retry
          ? `${failure.message}. It will be tried again in ${Math.round((retryDelayAfter(jobAttempt) as number) / 60)} min`
          : failure.message,
        payload: failure,
      });
      if (!retry && delivery.type !== DeliveryType.TAKEDOWN) {
        // A failed delivery never moves the release back; its stores say what went wrong.
        await manager.getRepository(ReleaseStore).update(
          {
            releaseId: delivery.releaseId,
            storeId: In(delivery.storeIds),
            deliveryId: delivery.id,
          },
          { deliveryStatus: ReleaseDeliveryStatus.FAILED, deliveryMessage: failure.message },
        );
      }
    });
    return retry;
  }
}
