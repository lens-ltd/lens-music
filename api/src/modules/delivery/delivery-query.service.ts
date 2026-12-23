import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { DeliveryStatus } from '../../constants/delivery.constants';
import { ReleaseStatus } from '../../constants/release.constants';
import { ReleaseDeliveryStatus } from '../../constants/store.constants';
import { Delivery } from '../../entities/delivery.entity';
import { DeliveryEvent } from '../../entities/delivery-event.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Store } from '../../entities/store.entity';
import { MAX_PAGE_SIZE, getPagination, getPagingData } from '../../helpers/pagination.helper';
import { UUID } from '../../types/common.types';
import { ListDeliveriesQueryDto } from './dto/delivery.dto';

/**
 * What an artist sees for a store. No partner names and no DDEX terms: a
 * store is queued, processing, live, or needs attention.
 */
export type StoreLineState =
  | 'NOT_SENT'
  | 'QUEUED'
  | 'PROCESSING'
  | 'LIVE'
  | 'NEEDS_ATTENTION'
  | 'REMOVING'
  | 'REMOVED';

const STORE_LINE_STATE: Record<ReleaseDeliveryStatus, StoreLineState> = {
  [ReleaseDeliveryStatus.PENDING]: 'NOT_SENT',
  [ReleaseDeliveryStatus.QUEUED]: 'QUEUED',
  [ReleaseDeliveryStatus.IN_PROGRESS]: 'PROCESSING',
  [ReleaseDeliveryStatus.DELIVERED]: 'PROCESSING',
  [ReleaseDeliveryStatus.LIVE]: 'LIVE',
  [ReleaseDeliveryStatus.FAILED]: 'NEEDS_ATTENTION',
  [ReleaseDeliveryStatus.TAKEDOWN_REQUESTED]: 'REMOVING',
  [ReleaseDeliveryStatus.TAKEN_DOWN]: 'REMOVED',
};

export const storeLineState = (status: ReleaseDeliveryStatus): StoreLineState =>
  STORE_LINE_STATE[status] ?? 'NOT_SENT';

const TAKEDOWN_FROM: readonly ReleaseStatus[] = [ReleaseStatus.DELIVERED, ReleaseStatus.LIVE];

@Injectable()
export class DeliveryQueryService {
  constructor(
    @InjectRepository(Delivery)
    private readonly deliveries: Repository<Delivery>,
    @InjectRepository(DeliveryEvent)
    private readonly events: Repository<DeliveryEvent>,
    @InjectRepository(Release)
    private readonly releases: Repository<Release>,
    @InjectRepository(ReleaseStore)
    private readonly releaseStores: Repository<ReleaseStore>,
    @InjectRepository(Store)
    private readonly stores: Repository<Store>,
  ) {}

  /** How many audio files a package of the release holds. */
  async audioFileCount(releaseId: string): Promise<number> {
    const [{ count }]: Array<{ count: number }> = await this.releases.query(
      `SELECT count(*)::int AS "count" FROM "tracks" t
        WHERE t."release_id" = $1 AND EXISTS (SELECT 1 FROM "audio_files" a WHERE a."track_id" = t."id")`,
      [releaseId],
    );
    return count;
  }

  async list(query: ListDeliveriesQueryDto) {
    const { take, skip } = getPagination({ page: query.page, size: query.size });
    const builder = this.deliveries
      .createQueryBuilder('delivery')
      .leftJoin('delivery.release', 'release')
      .leftJoin('delivery.partner', 'partner')
      .select([
        'delivery.id',
        'delivery.type',
        'delivery.status',
        'delivery.attempt',
        'delivery.storeIds',
        'delivery.queuedAt',
        'delivery.sentAt',
        'delivery.acknowledgedAt',
        'delivery.error',
        'delivery.createdAt',
        'release.id',
        'release.title',
        'release.upc',
        'release.coverArtUrl',
        'partner.id',
        'partner.name',
        'partner.slug',
        'partner.kind',
        'partner.isSandbox',
      ])
      .orderBy('delivery.createdAt', 'DESC')
      .take(take)
      .skip(skip);
    if (query.status) builder.andWhere('delivery.status = :status', { status: query.status });
    if (query.type) builder.andWhere('delivery.type = :type', { type: query.type });
    if (query.partnerId) {
      builder.andWhere('delivery.partnerId = :partnerId', { partnerId: query.partnerId });
    }
    if (query.releaseId) {
      builder.andWhere('delivery.releaseId = :releaseId', { releaseId: query.releaseId });
    }
    return getPagingData({
      data: await builder.getManyAndCount(),
      size: take,
      page: query.page,
    });
  }

  /** How many deliveries are in each status, and how many takedowns wait for a decision. */
  async summary() {
    const rows: Array<{ status: DeliveryStatus; count: string }> = await this.deliveries
      .createQueryBuilder('delivery')
      .select('delivery.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('delivery.status')
      .getRawMany();
    const byStatus = Object.fromEntries(
      Object.values(DeliveryStatus).map((status) => [status, 0]),
    ) as Record<DeliveryStatus, number>;
    for (const row of rows) byStatus[row.status] = Number(row.count);
    const takedownRequests = await this.releases
      .createQueryBuilder('release')
      .where('release.takedownRequestedAt IS NOT NULL')
      .andWhere('release.status IN (:...statuses)', { statuses: [...TAKEDOWN_FROM] })
      .getCount();
    return {
      byStatus,
      // Work that waits for a person.
      needsAttention: byStatus.FAILED,
      waitingForUpload: await this.deliveries
        .createQueryBuilder('delivery')
        .innerJoin('delivery.partner', 'partner')
        .where('delivery.status = :status', { status: DeliveryStatus.SENDING })
        .andWhere("partner.kind = 'MANUAL'")
        .getCount(),
      inProgress: byStatus.QUEUED + byStatus.BUILDING + byStatus.SENDING + byStatus.SENT,
      takedownRequests,
    };
  }

  async detail(deliveryId: UUID) {
    const delivery = await this.deliveries.findOne({
      where: { id: deliveryId },
      relations: { partner: true, requestedBy: true },
    });
    if (!delivery) throw new NotFoundException('Delivery not found');
    const [release, events, stores, releaseStores] = await Promise.all([
      this.releases.findOne({
        where: { id: delivery.releaseId },
        select: ['id', 'title', 'upc', 'status', 'coverArtUrl', 'digitalReleaseDate'],
        withDeleted: true,
      }),
      this.events.find({
        where: { deliveryId },
        relations: { store: true, createdBy: true },
        order: { occurredAt: 'ASC', createdAt: 'ASC' },
      }),
      delivery.storeIds.length
        ? this.stores.find({ where: { id: In(delivery.storeIds) }, order: { sortOrder: 'ASC' } })
        : Promise.resolve([]),
      delivery.storeIds.length
        ? this.releaseStores.find({
            where: { releaseId: delivery.releaseId, storeId: In(delivery.storeIds) },
          })
        : Promise.resolve([]),
    ]);
    const statusOf = new Map(releaseStores.map((item) => [item.storeId, item]));
    return {
      id: delivery.id,
      type: delivery.type,
      status: delivery.status,
      attempt: delivery.attempt,
      messageId: delivery.messageId,
      batchId: delivery.batchId,
      partnerReleaseId: delivery.partnerReleaseId,
      hasPackage: Boolean(delivery.packageKey),
      packageSizeBytes: delivery.packageSizeBytes ? Number(delivery.packageSizeBytes) : null,
      error: delivery.error ?? null,
      queuedAt: delivery.queuedAt,
      sentAt: delivery.sentAt,
      acknowledgedAt: delivery.acknowledgedAt,
      createdAt: delivery.createdAt,
      requestedBy: delivery.requestedBy
        ? { id: delivery.requestedBy.id, name: delivery.requestedBy.name }
        : null,
      partner: {
        id: delivery.partner.id,
        name: delivery.partner.name,
        slug: delivery.partner.slug,
        kind: delivery.partner.kind,
        isSandbox: delivery.partner.isSandbox,
      },
      release,
      stores: stores.map((store) => {
        const item = statusOf.get(store.id);
        // The store row follows whichever delivery touched it last.
        const mine = item?.deliveryId === delivery.id;
        return {
          id: store.id,
          name: store.name,
          slug: store.slug,
          deliveryStatus: item?.deliveryStatus ?? ReleaseDeliveryStatus.PENDING,
          isCurrent: mine,
          message: item?.deliveryMessage ?? null,
          storeUrl: item?.storeUrl ?? null,
          liveAt: item?.liveAt ?? null,
          takenDownAt: item?.takenDownAt ?? null,
        };
      }),
      events: events.map((event) => ({
        id: event.id,
        kind: event.kind,
        source: event.source,
        message: event.message ?? null,
        occurredAt: event.occurredAt,
        store: event.store ? { id: event.store.id, name: event.store.name } : null,
        actor: event.createdBy ? { id: event.createdBy.id, name: event.createdBy.name } : null,
      })),
    };
  }

  /** The delivery of a release as its owner sees it: one line per store. */
  async releaseView(release: Release, options: { forStaff: boolean }) {
    const releaseStores = await this.releaseStores.find({
      where: { releaseId: release.id },
      relations: { store: true },
      order: { store: { sortOrder: 'ASC', name: 'ASC' } },
    });
    const lines = releaseStores.map((item) => ({
      storeId: item.storeId,
      name: item.store?.name ?? '',
      slug: item.store?.slug ?? '',
      state: storeLineState(item.deliveryStatus),
      storeUrl: item.deliveryStatus === ReleaseDeliveryStatus.LIVE ? (item.storeUrl ?? null) : null,
      liveAt: item.liveAt ?? null,
      takenDownAt: item.takenDownAt ?? null,
      // The recipient's own words may name a partner; only staff read them.
      ...(options.forStaff
        ? { deliveryStatus: item.deliveryStatus, message: item.deliveryMessage ?? null }
        : {}),
    }));
    const deliveries = options.forStaff
      ? await this.deliveries.find({
          where: { releaseId: release.id },
          relations: { partner: true },
          order: { createdAt: 'DESC' },
          take: 20,
        })
      : [];
    return {
      releaseId: release.id,
      releaseStatus: release.status,
      stores: lines,
      takedown: {
        requestedAt: release.takedownRequestedAt ?? null,
        reason: release.takedownReason ?? null,
        canRequest: TAKEDOWN_FROM.includes(release.status) && !release.takedownRequestedAt,
        awaitingDecision:
          Boolean(release.takedownRequestedAt) && TAKEDOWN_FROM.includes(release.status),
      },
      ...(options.forStaff
        ? {
            deliveries: deliveries.map((delivery) => ({
              id: delivery.id,
              type: delivery.type,
              status: delivery.status,
              partnerName: delivery.partner?.name ?? '',
              createdAt: delivery.createdAt,
              error: delivery.error?.message ?? null,
            })),
          }
        : {}),
    };
  }

  /** Releases whose owner asked for a takedown that nobody has decided yet. */
  async takedownRequests() {
    const releases = await this.releases.find({
      where: { status: In([...TAKEDOWN_FROM]), takedownRequestedAt: Not(IsNull()) },
      relations: { createdBy: true },
      // Longest waiting first; the rest follow once these are decided.
      order: { takedownRequestedAt: 'ASC' },
      take: MAX_PAGE_SIZE,
    });
    return releases.map((release) => ({
      releaseId: release.id,
      title: release.title,
      upc: release.upc ?? null,
      status: release.status,
      coverArtUrl: release.coverArtUrl ?? null,
      requestedAt: release.takedownRequestedAt,
      requestedById: release.takedownRequestedById ?? null,
      reason: release.takedownReason ?? null,
      owner: release.createdBy ? { id: release.createdBy.id, name: release.createdBy.name } : null,
    }));
  }
}

