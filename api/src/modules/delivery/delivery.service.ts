import { recordStatusChange } from '../releases/release-history';
import { isValidIsrc } from '../../helpers/tracks.helper';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import {
  DELIVERY_JOB,
  DELIVERY_TRANSITIONS,
  DeliveryEventSource,
  DeliveryPartnerKind,
  DeliveryStatus,
  DeliveryType,
  OPEN_DELIVERY_STATUSES,
} from '../../constants/delivery.constants';
import { ReleaseStatus, ReleaseTerritoryMode } from '../../constants/release.constants';
import { ReleaseDeliveryStatus } from '../../constants/store.constants';
import { Deal } from '../../entities/deal.entity';
import { Delivery } from '../../entities/delivery.entity';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Store } from '../../entities/store.entity';
import { StoreRoute } from '../../entities/store-route.entity';
import { Track } from '../../entities/track.entity';
import { UUID } from '../../types/common.types';
import {
  DdexErnGeneratorService,
  ErnReleaseData,
} from '../ddex/ddex-ern-generator.service';
import { IdentifiersService } from '../identifiers/identifiers.service';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { transition } from '../releases/release-transitions';
import { AdapterRegistry } from './adapters/adapter.registry';
import {
  AssetLocator,
  DeliveryContext,
  DeliveryIssue,
  TerritoryScope,
} from './adapters/delivery-adapter.interface';
import { deliveryContentHash, deliveryIdempotencyKey } from './delivery-content-hash';
import { recordDeliveryEvent, syncReleaseStatus } from './delivery-status.service';
import { storeStatusWhenQueued, storeStatusWhenSent } from './delivery-status.rules';
import { audioReadUrl } from '../uploads/audio-location';
import { primaryAudioFile } from './packaging/ddex-package.builder';

/** The stores of one release that one partner carries. */
export interface DeliveryGroup {
  partner: DeliveryPartner;
  routes: StoreRoute[];
}

export interface DeliveryPlan {
  groups: DeliveryGroup[];
  /** Stores the release is meant for that no active partner carries. */
  unrouted: Store[];
}

/** Statuses a release may be in for a delivery to be queued by hand. */
const DELIVERABLE_STATUSES: readonly ReleaseStatus[] = [
  ReleaseStatus.APPROVED,
  ReleaseStatus.DELIVERING,
  ReleaseStatus.DELIVERED,
  ReleaseStatus.LIVE,
];

const TAKEDOWN_FROM: readonly ReleaseStatus[] = [ReleaseStatus.DELIVERED, ReleaseStatus.LIVE];

/** A store is "out there" once a partner has the package for it. */
const REACHED_STORE_STATUSES: readonly ReleaseDeliveryStatus[] = [
  ReleaseDeliveryStatus.IN_PROGRESS,
  ReleaseDeliveryStatus.DELIVERED,
  ReleaseDeliveryStatus.LIVE,
];

/**
 * Owns every delivery (DLV-9). A release goes to partners, not to stores: each
 * store is reached through its highest-priority active route. A `Delivery`
 * row exists before any byte leaves and is the only thing that moves a
 * store's delivery status. The work itself runs in a job, never in a request.
 */
@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Delivery)
    private readonly deliveries: Repository<Delivery>,
    @InjectRepository(Release)
    private readonly releases: Repository<Release>,
    @InjectRepository(ReleaseStore)
    private readonly releaseStores: Repository<ReleaseStore>,
    @InjectRepository(StoreRoute)
    private readonly routes: Repository<StoreRoute>,
    @InjectRepository(Deal)
    private readonly deals: Repository<Deal>,
    private readonly generator: DdexErnGeneratorService,
    private readonly registry: AdapterRegistry,
    private readonly identifiers: IdentifiersService,
    private readonly config: ConfigService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  // ---------------------------------------------------------------- planning

  /** Which partner carries each store of a release. */
  async planDelivery(releaseId: UUID): Promise<DeliveryPlan> {
    const releaseStores = await this.releaseStores.find({
      where: { releaseId },
      relations: { store: true },
    });
    const stores = releaseStores
      .map((item) => item.store)
      .filter((store): store is Store => Boolean(store?.isActive));
    if (stores.length === 0) return { groups: [], unrouted: [] };

    const routes = await this.routes.find({
      where: { storeId: In(stores.map((store) => store.id)), isActive: true },
      relations: { partner: true, store: true },
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
    // Routes arrive best first, so the first one seen for a store wins.
    const winner = new Map<UUID, StoreRoute>();
    for (const route of routes) {
      if (!route.partner?.isActive || winner.has(route.storeId)) continue;
      winner.set(route.storeId, route);
    }

    const groups = new Map<UUID, DeliveryGroup>();
    for (const route of winner.values()) {
      const group = groups.get(route.partnerId) ?? { partner: route.partner, routes: [] };
      group.routes.push(route);
      groups.set(route.partnerId, group);
    }
    return {
      groups: [...groups.values()].sort((a, b) => a.partner.slug.localeCompare(b.partner.slug)),
      unrouted: stores.filter((store) => !winner.has(store.id)),
    };
  }

  /**
   * A takedown goes to whoever was sent the release, which is not always who
   * carries the store today.
   */
  private async planTakedown(releaseId: UUID): Promise<DeliveryPlan> {
    const reached = await this.releaseStores.find({
      where: [
        { releaseId, deliveryStatus: In([...REACHED_STORE_STATUSES]) },
        // It was sent once, even if an update since is waiting or failed.
        { releaseId, ddexMessageSentAt: Not(IsNull()), deliveryStatus: Not(ReleaseDeliveryStatus.TAKEN_DOWN) },
      ],
    });
    const deliveryIds = [...new Set(reached.map((item) => item.deliveryId).filter(Boolean))];
    if (deliveryIds.length === 0) return { groups: [], unrouted: [] };
    const sent = await this.deliveries.find({
      where: { id: In(deliveryIds as UUID[]) },
      relations: { partner: true },
    });
    const partnerOf = new Map(sent.map((delivery) => [delivery.id, delivery.partner]));

    const groups = new Map<UUID, DeliveryGroup>();
    for (const item of reached) {
      const partner = item.deliveryId ? partnerOf.get(item.deliveryId) : undefined;
      if (!partner) continue;
      const group = groups.get(partner.id) ?? { partner, routes: [] };
      group.routes.push(
        this.routes.create({ storeId: item.storeId, partnerId: partner.id, partner }),
      );
      groups.set(partner.id, group);
    }
    return { groups: [...groups.values()], unrouted: [] };
  }

  private dealsFor(releaseId: UUID, storeIds: UUID[]): Promise<Deal[]> {
    return this.deals.find({
      where: [
        { releaseId, isActive: true, storeId: IsNull() },
        ...(storeIds.length ? [{ releaseId, isActive: true, storeId: In(storeIds) }] : []),
      ],
      order: { startDate: 'ASC', createdAt: 'ASC' },
    });
  }

  /** What stops a release from being delivered, for the review screen. */
  async blockers(releaseId: UUID): Promise<DeliveryIssue[]> {
    const [data, plan] = await Promise.all([
      this.generator.loadReleaseData(releaseId),
      this.planDelivery(releaseId),
    ]);
    const issues = new Map<string, DeliveryIssue>();
    const add = (issue: DeliveryIssue) => issues.set(`${issue.code}:${issue.message}`, issue);

    if (plan.groups.length === 0) {
      add({ code: 'routes.none', message: 'No store of this release is routed to a partner' });
    }
    if (plan.unrouted.length > 0) {
      add({
        code: 'routes.missing',
        message: `No partner carries: ${plan.unrouted.map((store) => store.name).join(', ')}`,
      });
    }
    for (const group of plan.groups) {
      if (!this.registry.supports(group.partner)) {
        add({
          code: 'adapter.missing',
          message: `Lens cannot deliver to ${group.partner.name} yet`,
        });
        continue;
      }
      const deals = await this.dealsFor(
        releaseId,
        group.routes.map((route) => route.storeId),
      );
      this.generator.blockers(data, group.partner, deals).forEach(add);
    }
    // An unverified primary artist stops approval, not delivery, but the
    // reviewer needs it in the same list (VER-4).
    const unverified: Array<{ name: string }> = await this.dataSource.query(
      `SELECT COALESCE(NULLIF(c."display_name", ''), c."name") AS "name"
       FROM "release_contributors" rc JOIN "contributors" c ON c."id" = rc."contributor_id"
       WHERE rc."release_id" = $1 AND rc."role" = 'PRIMARY_ARTIST' AND c."verification_status" <> 'VERIFIED'
       ORDER BY rc."sequence_number" NULLS LAST, c."name"`,
      [releaseId],
    );
    for (const artist of unverified) {
      add({ code: 'artist.unverified', message: `${artist.name} is not a verified artist yet` });
    }
    // A missing code is no blocker when Lens will assign one as the delivery
    // is built (ensureCodes). A code that is present but wrong still is.
    const codes = await this.identifiers.getSummary();
    const willAssignUpc = !data.release.upc?.trim() && codes.upcs.available > 0;
    const willAssignIsrcs =
      codes.isrc.configured &&
      data.tracks.every((track) => !track.isrc?.trim() || isValidIsrc(track.isrc));
    return [...issues.values()].filter(
      (issue) =>
        !(issue.code === 'upc.missing' && willAssignUpc) &&
        !(issue.code === 'isrc.missing' && willAssignIsrcs),
    );
  }

  // ---------------------------------------------------------------- queueing

  /**
   * Creates and queues the deliveries of a release: one per partner. Called
   * when a release is approved, and by an admin to deliver again after a
   * change. A delivery that would send what an earlier one already sent is not
   * created twice.
   */
  async enqueueForRelease(
    releaseId: UUID,
    kind: 'RELEASE' | 'TAKEDOWN',
    actor?: Pick<AuthUser, 'id'>,
  ): Promise<Delivery[]> {
    const data = await this.generator.loadReleaseData(releaseId);
    const plan =
      kind === 'TAKEDOWN' ? await this.planTakedown(releaseId) : await this.planDelivery(releaseId);

    const prepared: Array<{ group: DeliveryGroup; deals: Deal[]; storeIds: UUID[] }> = [];
    for (const group of plan.groups) {
      const storeIds = group.routes.map((route) => route.storeId).sort();
      prepared.push({ group, storeIds, deals: await this.dealsFor(releaseId, storeIds) });
    }

    const toQueue: Delivery[] = [];
    const result = await this.dataSource.transaction(async (manager) => {
      const deliveryRepository = manager.getRepository(Delivery);
      const release = await manager.getRepository(Release).findOne({
        where: { id: releaseId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!release) throw new NotFoundException('Release not found');

      const all: Delivery[] = [];
      for (const { group, deals, storeIds } of prepared) {
        const earlier = await deliveryRepository.find({
          where: { releaseId, partnerId: group.partner.id },
          order: { createdAt: 'DESC' },
        });
        const type =
          kind === 'TAKEDOWN'
            ? DeliveryType.TAKEDOWN
            : earlier.some(
                (delivery) =>
                  delivery.type !== DeliveryType.TAKEDOWN &&
                  (delivery.status === DeliveryStatus.SENT ||
                    delivery.status === DeliveryStatus.ACKNOWLEDGED),
              )
              ? DeliveryType.UPDATE
              : DeliveryType.INSERT;
        const idempotencyKey = deliveryIdempotencyKey({
          releaseId,
          partnerId: group.partner.id,
          type,
          storeIds,
          contentHash: deliveryContentHash(data, deals),
          nonce:
            type === DeliveryType.TAKEDOWN
              ? release.takedownRequestedAt?.toISOString()
              : undefined,
        });

        const same = earlier.find((delivery) => delivery.idempotencyKey === idempotencyKey);
        if (same && same.status !== DeliveryStatus.CANCELLED) {
          // Nothing changed since that delivery: it stands. A failed one is tried again.
          if (same.status === DeliveryStatus.FAILED) {
            await this.requeue(manager, same, DeliveryEventSource.SYSTEM, actor?.id);
            toQueue.push(same);
          }
          all.push(same);
          continue;
        }
        const open = earlier.find(
          (delivery) => delivery.type === type && OPEN_DELIVERY_STATUSES.includes(delivery.status),
        );
        if (open) {
          // One is already on its way; it will pick up the current data when it runs.
          all.push(open);
          continue;
        }
        // An earlier attempt that failed with other content is superseded.
        for (const stale of earlier.filter(
          (delivery) => delivery.type === type && delivery.status === DeliveryStatus.FAILED,
        )) {
          await deliveryRepository.update(stale.id, { status: DeliveryStatus.CANCELLED });
          await recordDeliveryEvent(manager, {
            deliveryId: stale.id,
            source: DeliveryEventSource.SYSTEM,
            kind: 'CANCELLED',
            message: 'Replaced by a newer delivery',
            actorId: actor?.id,
          });
        }

        const delivery = await deliveryRepository.save(
          deliveryRepository.create({
            // A cancelled delivery keeps its key; the new one is told apart from it.
            idempotencyKey: same
              ? deliveryIdempotencyKey({
                  releaseId,
                  partnerId: group.partner.id,
                  type,
                  storeIds,
                  contentHash: idempotencyKey,
                  nonce: new Date().toISOString(),
                })
              : idempotencyKey,
            releaseId,
            partnerId: group.partner.id,
            type,
            status: DeliveryStatus.QUEUED,
            attempt: 0,
            storeIds,
            queuedAt: new Date(),
            requestedById: actor?.id,
            createdById: actor?.id,
          }),
        );
        await manager.getRepository(ReleaseStore).update(
          { releaseId, storeId: In(storeIds) },
          {
            deliveryStatus: storeStatusWhenQueued(type),
            deliveryId: delivery.id,
            deliveryMessage: null as never,
          },
        );
        await recordDeliveryEvent(manager, {
          deliveryId: delivery.id,
          source: actor ? DeliveryEventSource.ADMIN : DeliveryEventSource.SYSTEM,
          kind: 'QUEUED',
          message: `Queued for ${group.partner.name} (${storeIds.length} ${storeIds.length === 1 ? 'store' : 'stores'})`,
          actorId: actor?.id,
        });
        toQueue.push(delivery);
        all.push(delivery);
      }

      // Approved → delivering once the first delivery is queued.
      if (release.status === ReleaseStatus.APPROVED && all.length > 0) {
        transition(release, ReleaseStatus.DELIVERING, actor);
        await manager.getRepository(Release).update(release.id, {
          status: release.status,
          lastUpdatedById: release.lastUpdatedById,
        });
        await recordStatusChange(manager, {
          releaseId: release.id,
          from: ReleaseStatus.APPROVED,
          to: ReleaseStatus.DELIVERING,
          actorId: actor?.id,
        });
      }
      return all;
    });

    // Jobs start only after the rows they read are committed.
    for (const delivery of toQueue) {
      await this.queue.enqueue(DELIVERY_JOB, { deliveryId: delivery.id });
    }
    if (kind === 'RELEASE' && plan.unrouted.length > 0) {
      this.logger.warn(
        `Release ${releaseId}: no partner carries ${plan.unrouted.map((store) => store.slug).join(', ')}`,
      );
    }
    return result;
  }

  /** An admin asks for the release to be delivered, or delivered again. */
  async deliverRelease(releaseId: UUID, actor: AuthUser): Promise<Delivery[]> {
    const release = await this.releases.findOne({ where: { id: releaseId } });
    if (!release) throw new NotFoundException('Release not found');
    if (release.revisionOfId || !DELIVERABLE_STATUSES.includes(release.status)) {
      throw new ConflictException('Only an approved release can be delivered');
    }
    const deliveries = await this.enqueueForRelease(releaseId, 'RELEASE', actor);
    if (deliveries.length === 0) {
      throw new BadRequestException('No store of this release is routed to a partner');
    }
    return deliveries;
  }

  private async requeue(
    manager: EntityManager,
    delivery: Delivery,
    source: DeliveryEventSource,
    actorId?: UUID,
  ): Promise<void> {
    await manager.getRepository(Delivery).update(delivery.id, {
      status: DeliveryStatus.QUEUED,
      queuedAt: new Date(),
      error: null,
    });
    delivery.status = DeliveryStatus.QUEUED;
    await manager.getRepository(ReleaseStore).update(
      { releaseId: delivery.releaseId, storeId: In(delivery.storeIds), deliveryId: delivery.id },
      { deliveryStatus: storeStatusWhenQueued(delivery.type), deliveryMessage: null as never },
    );
    await recordDeliveryEvent(manager, {
      deliveryId: delivery.id,
      source,
      kind: 'RETRIED',
      message: 'Queued again',
      actorId,
    });
  }

  /** Tries a failed delivery again. A manual package can also be built again. */
  async retry(deliveryId: UUID, actor: AuthUser): Promise<Delivery> {
    const delivery = await this.dataSource.transaction(async (manager) => {
      const found = await manager.getRepository(Delivery).findOne({
        where: { id: deliveryId },
        relations: { partner: true },
        lock: { mode: 'pessimistic_write', tables: ['deliveries'] },
      });
      if (!found) throw new NotFoundException('Delivery not found');
      const rebuild =
        found.status === DeliveryStatus.SENDING && found.partner.kind === DeliveryPartnerKind.MANUAL;
      if (found.status !== DeliveryStatus.FAILED && !rebuild) {
        throw new ConflictException('Only a failed delivery can be tried again');
      }
      await this.requeue(manager, found, DeliveryEventSource.ADMIN, actor.id);
      return found;
    });
    await this.queue.enqueue(DELIVERY_JOB, { deliveryId: delivery.id });
    return delivery;
  }

  /** Stops a delivery that has not been sent. Its stores go back to not sent. */
  async cancel(deliveryId: UUID, actor: AuthUser): Promise<Delivery> {
    return this.dataSource.transaction(async (manager) => {
      const delivery = await manager.getRepository(Delivery).findOne({
        where: { id: deliveryId },
        relations: { partner: true },
        lock: { mode: 'pessimistic_write', tables: ['deliveries'] },
      });
      if (!delivery) throw new NotFoundException('Delivery not found');
      // A manual package waiting for upload has not gone anywhere yet.
      const waitingForUpload =
        delivery.status === DeliveryStatus.SENDING &&
        delivery.partner.kind === DeliveryPartnerKind.MANUAL;
      if (
        !DELIVERY_TRANSITIONS[delivery.status].includes(DeliveryStatus.CANCELLED) &&
        !waitingForUpload
      ) {
        throw new ConflictException('This delivery has been sent and cannot be cancelled');
      }
      await manager.getRepository(Delivery).update(delivery.id, {
        status: DeliveryStatus.CANCELLED,
      });
      delivery.status = DeliveryStatus.CANCELLED;
      if (delivery.type !== DeliveryType.TAKEDOWN) {
        await manager.getRepository(ReleaseStore).update(
          {
            releaseId: delivery.releaseId,
            storeId: In(delivery.storeIds),
            deliveryId: delivery.id,
          },
          {
            // Without the update, stores keep what they had.
            deliveryStatus: () =>
              delivery.type === DeliveryType.UPDATE
                ? `CASE WHEN "live_at" IS NOT NULL THEN 'LIVE' WHEN "ddex_message_sent_at" IS NOT NULL THEN 'DELIVERED' ELSE 'PENDING' END::release_stores_delivery_status_enum`
                : `'PENDING'`,
            deliveryMessage: null as never,
          },
        );
      }
      await recordDeliveryEvent(manager, {
        deliveryId: delivery.id,
        source: DeliveryEventSource.ADMIN,
        kind: 'CANCELLED',
        actorId: actor.id,
      });
      return delivery;
    });
  }

  /** An admin has uploaded a manual package to the recipient. */
  async markSent(deliveryId: UUID, actor: AuthUser): Promise<Delivery> {
    return this.dataSource.transaction(async (manager) => {
      const delivery = await manager.getRepository(Delivery).findOne({
        where: { id: deliveryId },
        relations: { partner: true },
        lock: { mode: 'pessimistic_write', tables: ['deliveries'] },
      });
      if (!delivery) throw new NotFoundException('Delivery not found');
      if (delivery.partner.kind !== DeliveryPartnerKind.MANUAL) {
        throw new ConflictException('Only a manual delivery is marked as sent by hand');
      }
      if (delivery.status !== DeliveryStatus.SENDING || !delivery.packageKey) {
        throw new ConflictException('This delivery has no package waiting to be uploaded');
      }
      await this.recordSent(manager, delivery, DeliveryEventSource.ADMIN, actor.id);
      return delivery;
    });
  }

  /** The partner has the package: the only place a sent time is written. */
  async recordSent(
    manager: EntityManager,
    delivery: Delivery,
    source: DeliveryEventSource,
    actorId?: UUID,
  ): Promise<void> {
    const sentAt = new Date();
    await manager.getRepository(Delivery).update(delivery.id, {
      status: DeliveryStatus.SENT,
      sentAt,
    });
    delivery.status = DeliveryStatus.SENT;
    delivery.sentAt = sentAt;
    await manager.getRepository(ReleaseStore).update(
      { releaseId: delivery.releaseId, storeId: In(delivery.storeIds), deliveryId: delivery.id },
      {
        deliveryStatus: storeStatusWhenSent(delivery.type),
        ddexMessageId: delivery.messageId,
        ddexMessageSentAt: sentAt,
      },
    );
    await recordDeliveryEvent(manager, {
      deliveryId: delivery.id,
      source,
      kind: 'SENT',
      message:
        source === DeliveryEventSource.ADMIN ? 'Marked as uploaded to the recipient' : undefined,
      actorId,
    });
    await syncReleaseStatus(manager, delivery.releaseId);
  }

  // ----------------------------------------------------------------- context

  /**
   * A release is submitted without codes when the pool was empty. Before a
   * delivery is built it gets another chance, so importing codes and trying
   * again is enough.
   */
  async ensureCodes(releaseId: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const release = await manager.getRepository(Release).findOne({ where: { id: releaseId } });
      if (!release) return;
      const tracks = await manager.getRepository(Track).find({ where: { releaseId } });
      await this.identifiers.assignUpc(release, manager);
      await this.identifiers.assignIsrcs(
        tracks,
        new Date(release.originalReleaseDate ?? release.digitalReleaseDate ?? Date.now()),
        manager,
      );
    });
  }

  /** Everything an adapter needs for one delivery, read fresh. */
  async buildContext(
    delivery: Delivery,
  ): Promise<{ context: DeliveryContext; data: ErnReleaseData }> {
    const data = await this.generator.loadReleaseData(delivery.releaseId);
    const partner =
      delivery.partner ??
      (await this.dataSource
        .getRepository(DeliveryPartner)
        .findOneOrFail({ where: { id: delivery.partnerId } }));
    const routes = delivery.storeIds.length
      ? await this.routes.find({
          where: { partnerId: partner.id, storeId: In(delivery.storeIds) },
          relations: { store: true },
        })
      : [];
    const deals = await this.dealsFor(delivery.releaseId, delivery.storeIds);
    const { release } = data;
    const territories: TerritoryScope = {
      mode: release.territoryMode ?? ReleaseTerritoryMode.WORLDWIDE,
      codes:
        release.territoryMode === ReleaseTerritoryMode.WORLDWIDE
          ? []
          : (release.territories ?? []).map((code) => code.toUpperCase()),
    };
    const assets: AssetLocator = {
      audioUrl: (trackId) => {
        const file = primaryAudioFile(data.tracks.find((track) => track.id === trackId)?.audioFiles);
        return file && audioReadUrl(file.storagePath);
      },
      coverUrl: () => release.coverArtUrl,
    };
    release.tracks = data.tracks;
    return {
      data,
      context: { release, partner, stores: routes, territories, deals, assets, delivery },
    };
  }

  /** The key of a delivery as it would be computed from the release now. */
  currentKey(delivery: Delivery, data: ErnReleaseData, deals: Deal[]): string {
    return deliveryIdempotencyKey({
      releaseId: delivery.releaseId,
      partnerId: delivery.partnerId,
      type: delivery.type,
      storeIds: delivery.storeIds,
      contentHash: deliveryContentHash(data, deals),
      nonce:
        delivery.type === DeliveryType.TAKEDOWN
          ? data.release.takedownRequestedAt?.toISOString()
          : undefined,
    });
  }

  // ---------------------------------------------------------------- takedown

  /** The owner of a release asks for it to be taken down (LIFE-6). */
  async requestTakedown(releaseId: UUID, reason: string, actor: AuthUser): Promise<Release> {
    const release = await this.releases.findOne({ where: { id: releaseId } });
    if (!release) throw new NotFoundException('Release not found');
    if (!TAKEDOWN_FROM.includes(release.status)) {
      throw new ConflictException('Only a delivered or live release can be taken down');
    }
    if (release.takedownRequestedAt) {
      throw new ConflictException('A takedown has already been requested for this release');
    }
    release.takedownRequestedAt = new Date();
    release.takedownRequestedById = actor.id;
    release.takedownReason = reason.trim();
    return this.releases.save(release);
  }

  /** Operations declines a request: the release stays as it is. */
  async declineTakedown(releaseId: UUID, actor: AuthUser): Promise<Release> {
    const release = await this.releases.findOne({ where: { id: releaseId } });
    if (!release) throw new NotFoundException('Release not found');
    if (!release.takedownRequestedAt || release.status === ReleaseStatus.TAKEDOWN_REQUESTED) {
      throw new ConflictException('This release has no takedown request waiting');
    }
    release.takedownRequestedAt = null;
    release.takedownRequestedById = null;
    release.takedownReason = null;
    release.lastUpdatedById = actor.id;
    return this.releases.save(release);
  }

  /**
   * Operations approves a request: the release and its stores await takedown
   * and one TAKEDOWN delivery is queued for each partner that was sent it.
   */
  async approveTakedown(releaseId: UUID, actor: AuthUser): Promise<Delivery[]> {
    const today = new Date().toISOString().slice(0, 10);
    await this.dataSource.transaction(async (manager) => {
      const release = await manager.getRepository(Release).findOne({
        where: { id: releaseId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!release) throw new NotFoundException('Release not found');
      if (!release.takedownRequestedAt) {
        throw new ConflictException('This release has no takedown request waiting');
      }
      if (release.takedownRequestedById === actor.id) {
        throw new ForbiddenException(
          'You asked for this takedown, so someone else has to approve it',
        );
      }
      const from = release.status;
      transition(release, ReleaseStatus.TAKEDOWN_REQUESTED, actor);
      await manager.getRepository(Release).update(release.id, {
        status: release.status,
        lastUpdatedById: actor.id,
      });
      await recordStatusChange(manager, {
        releaseId: release.id,
        from,
        to: ReleaseStatus.TAKEDOWN_REQUESTED,
        actorId: actor.id,
        note: release.takedownReason,
      });
      await manager.getRepository(Deal).update(
        { releaseId, isActive: true, takedownDate: IsNull() },
        { takedownDate: today, takedownReason: release.takedownReason ?? undefined },
      );
    });
    const deliveries = await this.enqueueForRelease(releaseId, 'TAKEDOWN', actor);
    if (deliveries.length === 0) {
      // Nothing was ever sent, so there is nothing to take down anywhere.
      const release = await this.releases.findOneOrFail({ where: { id: releaseId } });
      transition(release, ReleaseStatus.TAKENDOWN, actor);
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(Release).update(releaseId, { status: release.status });
        await recordStatusChange(manager, {
          releaseId,
          from: ReleaseStatus.TAKEDOWN_REQUESTED,
          to: ReleaseStatus.TAKENDOWN,
          actorId: actor.id,
        });
      });
    }
    return deliveries;
  }
}
