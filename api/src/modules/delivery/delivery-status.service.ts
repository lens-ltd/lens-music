import { recordStatusChange } from '../releases/release-history';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import {
  DELIVERY_TRANSITIONS,
  DeliveryEventSource,
  DeliveryStatus,
} from '../../constants/delivery.constants';
import { Delivery } from '../../entities/delivery.entity';
import { DeliveryEvent } from '../../entities/delivery-event.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Store } from '../../entities/store.entity';
import { UUID } from '../../types/common.types';
import { transition } from '../releases/release-transitions';
import { StatusUpdate } from './adapters/delivery-adapter.interface';
import {
  nextDeliveryStatus,
  nextStoreStatus,
  releaseStatusAfter,
} from './delivery-status.rules';

export interface RecordedEvent {
  deliveryId: UUID;
  storeId?: UUID;
  source: DeliveryEventSource;
  kind: string;
  message?: string;
  payload?: unknown;
  occurredAt?: Date;
  actorId?: UUID;
}

/** Appends to the delivery timeline. Events are never changed or removed. */
export async function recordDeliveryEvent(
  manager: EntityManager,
  event: RecordedEvent,
): Promise<void> {
  await manager.getRepository(DeliveryEvent).insert({
    deliveryId: event.deliveryId,
    storeId: event.storeId,
    source: event.source,
    kind: event.kind,
    message: event.message?.slice(0, 2000),
    payload: event.payload as never,
    occurredAt: event.occurredAt ?? new Date(),
    createdById: event.actorId,
  });
}

/**
 * Brings a release's status in line with its deliveries and stores. The only
 * place a delivery moves a release, and it goes through `transition()`.
 */
export async function syncReleaseStatus(manager: EntityManager, releaseId: UUID): Promise<void> {
  const release = await manager.getRepository(Release).findOne({ where: { id: releaseId } });
  if (!release) return;
  const [deliveries, stores] = await Promise.all([
    manager.getRepository(Delivery).find({ where: { releaseId }, select: ['type', 'status'] }),
    manager.getRepository(ReleaseStore).find({ where: { releaseId }, select: ['deliveryStatus'] }),
  ]);
  const next = releaseStatusAfter(release.status, {
    deliveries,
    stores: stores.map((store) => store.deliveryStatus),
  });
  if (next === release.status) return;
  const from = release.status;
  transition(release, next);
  await manager.getRepository(Release).update(release.id, { status: release.status });
  // Moved by what stores and partners reported, so by nobody in particular.
  await recordStatusChange(manager, { releaseId: release.id, from, to: next });
}

/**
 * Applies what a partner or a store says about a delivery. Acknowledgement
 * files, webhooks, polling and an admin's own entry all come through here, so
 * all of them write the same event table and follow the same rules.
 */
@Injectable()
export class DeliveryStatusService {
  private readonly logger = new Logger(DeliveryStatusService.name);

  constructor(private readonly dataSource: DataSource) {}

  async apply(
    updates: StatusUpdate[],
    source: DeliveryEventSource,
    actorId?: UUID,
  ): Promise<void> {
    for (const update of updates) {
      await this.dataSource.transaction((manager) =>
        this.applyOne(manager, update, source, actorId),
      );
    }
  }

  /** The same in the caller's transaction, for what a partner sent: it can only speak of its own deliveries. */
  async applyWithin(
    manager: EntityManager,
    updates: StatusUpdate[],
    source: DeliveryEventSource,
    { partnerId }: { partnerId: UUID },
  ): Promise<void> {
    for (const update of updates) {
      await this.applyOne(manager, update, source, undefined, partnerId);
    }
  }

  private async applyOne(
    manager: EntityManager,
    update: StatusUpdate,
    source: DeliveryEventSource,
    actorId?: UUID,
    partnerId?: UUID,
  ): Promise<void> {
    const deliveries = manager.getRepository(Delivery);
    const { deliveryId: id, messageId, partnerReleaseId } = update;
    const named = id ? { id } : messageId ? { messageId } : partnerReleaseId ? { partnerReleaseId } : null;
    const delivery = named
      ? await deliveries.findOne({
          where: { ...named, ...(partnerId ? { partnerId } : {}) },
          order: { createdAt: 'DESC' },
        })
      : null;
    if (!delivery) {
      this.logger.warn(`Status update for an unknown delivery ignored (${update.status})`);
      return;
    }

    let storeIds = delivery.storeIds;
    let store: Store | null = null;
    if (update.storeSlug) {
      store = await manager.getRepository(Store).findOne({ where: { slug: update.storeSlug } });
      if (!store || !delivery.storeIds.includes(store.id)) {
        this.logger.warn(
          `Status update for store "${update.storeSlug}" is not part of delivery ${delivery.id}`,
        );
        return;
      }
      storeIds = [store.id];
    }

    await recordDeliveryEvent(manager, {
      deliveryId: delivery.id,
      storeId: store?.id,
      source,
      kind: update.status,
      message: update.message,
      payload: update.raw,
      occurredAt: update.occurredAt,
      actorId,
    });

    const releaseStores = storeIds.length
      ? await manager.getRepository(ReleaseStore).find({
          where: { releaseId: delivery.releaseId, storeId: In(storeIds) },
        })
      : [];
    for (const releaseStore of releaseStores) {
      const next = nextStoreStatus(releaseStore.deliveryStatus, update.status, delivery.type);
      const changes: QueryDeepPartialEntity<ReleaseStore> = {
        deliveryStatus: next,
        deliveryId: delivery.id,
      };
      if (update.status === 'LIVE') {
        changes.liveAt = releaseStore.liveAt ?? update.occurredAt;
        if (update.storeUrl) changes.storeUrl = update.storeUrl;
      }
      if (update.status === 'TAKEN_DOWN') changes.takenDownAt = update.occurredAt;
      if (update.status === 'REJECTED' || update.status === 'FAILED') {
        changes.deliveryMessage = update.message ?? 'Rejected';
      } else {
        changes.deliveryMessage = () => 'NULL';
      }
      await manager.getRepository(ReleaseStore).update(releaseStore.id, changes);
    }

    const nextStatus = nextDeliveryStatus(delivery.status, update.status, !update.storeSlug);
    if (nextStatus !== delivery.status && DELIVERY_TRANSITIONS[delivery.status].includes(nextStatus)) {
      const changes: QueryDeepPartialEntity<Delivery> = { status: nextStatus };
      if (nextStatus === DeliveryStatus.ACKNOWLEDGED) {
        changes.acknowledgedAt = update.occurredAt;
        changes.error = null;
      }
      if (nextStatus === DeliveryStatus.FAILED) {
        changes.error = {
          message: update.message ?? 'The partner rejected the delivery',
          stage: 'partner',
        };
        // A rejection needs a person: nothing retries it.
        this.logger.warn(`Delivery ${delivery.id} was rejected: ${update.message ?? ''}`);
      }
      if (update.partnerReleaseId && !delivery.partnerReleaseId) {
        changes.partnerReleaseId = update.partnerReleaseId;
      }
      await deliveries.update(delivery.id, changes);
    }

    await syncReleaseStatus(manager, delivery.releaseId);
  }
}
