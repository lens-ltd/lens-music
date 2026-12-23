import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReleaseStatus, ReleaseType } from '../../constants/release.constants';
import { ReleaseDeliveryStatus } from '../../constants/store.constants';
import { DeliveryPartnerKind, DeliveryStatus } from '../../constants/delivery.constants';
import { Delivery } from '../../entities/delivery.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Track } from '../../entities/track.entity';
import { User } from '../../entities/user.entity';
import { HAS_PRIMARY_ARTIST } from '../releases/primary-artist-filter';
import { UUID } from '../../types/common.types';
import {
  DashboardActionItemDto,
  DashboardReleaseDto,
  DashboardDeliveryQueueDto,
  DashboardReviewQueueDto,
  DashboardSummaryDto,
} from './dto/dashboard-summary.dto';

type CountRow<TStatus extends string> = {
  status: TStatus;
  count: string;
};

type RecentReleaseRow = {
  id: string;
  title: string;
  coverArtUrl: string | null;
  type: ReleaseType | null;
  digitalReleaseDate: string | null;
  status: ReleaseStatus;
  trackCount: string;
  storeCount: string;
  updatedAt: Date | string;
};

/** Neither set means the whole platform. */
export interface DashboardScope {
  workspaceId?: UUID;
  artistId?: UUID;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    @InjectRepository(Track)
    private readonly trackRepository: Repository<Track>,
    @InjectRepository(ReleaseStore)
    private readonly releaseStoreRepository: Repository<ReleaseStore>,
    @InjectRepository(Delivery)
    private readonly deliveryRepository: Repository<Delivery>,
  ) {}

  /**
   * One workspace's catalogue, or the whole platform for someone who manages
   * every release. The platform view also carries the review queue.
   */
  async getSummary(
    scope: DashboardScope,
  ): Promise<DashboardSummaryDto> {
    // The queues are about the whole platform, so they go when one artist is picked.
    const platform = !scope.workspaceId && !scope.artistId;
    const { ownerClause, ownerParams } = this.ownerScope(scope);
    const today = new Date();
    const upcomingEnd = new Date(today);
    upcomingEnd.setUTCDate(upcomingEnd.getUTCDate() + 30);

    const todayDate = today.toISOString().slice(0, 10);
    const upcomingEndDate = upcomingEnd.toISOString().slice(0, 10);

    const [
      totals,
      trackTotal,
      pipelineRows,
      deliveryRows,
      recentReleaseRows,
      reviewFeedbackRows,
      failedDeliveryRows,
      reviewQueue,
      deliveryQueue,
    ] = await Promise.all([
      this.releaseRepository
        .createQueryBuilder('release')
        .select('COUNT(release.id)', 'releases')
        .addSelect(
          'COUNT(release.id) FILTER (WHERE release.status = :liveStatus)',
          'liveReleases',
        )
        .addSelect(
          `COUNT(release.id) FILTER (
            WHERE release.digitalReleaseDate BETWEEN :todayDate AND :upcomingEndDate
          )`,
          'upcomingReleases',
        )
        .where(ownerClause, ownerParams)
        .setParameters({
          liveStatus: ReleaseStatus.LIVE,
          todayDate,
          upcomingEndDate,
        })
        .getRawOne<{
          releases: string;
          liveReleases: string;
          upcomingReleases: string;
        }>(),
      this.trackRepository
        .createQueryBuilder('track')
        .innerJoin('track.release', 'release')
        .where(ownerClause, ownerParams)
        .getCount(),
      this.releaseRepository
        .createQueryBuilder('release')
        .select('release.status', 'status')
        .addSelect('COUNT(release.id)', 'count')
        .where(ownerClause, ownerParams)
        .groupBy('release.status')
        .getRawMany<CountRow<ReleaseStatus>>(),
      this.releaseStoreRepository
        .createQueryBuilder('releaseStore')
        .innerJoin('releaseStore.release', 'release')
        .select('releaseStore.deliveryStatus', 'status')
        .addSelect('COUNT(releaseStore.id)', 'count')
        .where(ownerClause, ownerParams)
        .groupBy('releaseStore.deliveryStatus')
        .getRawMany<CountRow<ReleaseDeliveryStatus>>(),
      this.getRecentReleases(scope),
      this.releaseRepository
        .createQueryBuilder('release')
        .select('release.id', 'releaseId')
        .addSelect('release.title', 'releaseTitle')
        .addSelect('release.reviewNotes', 'reviewNotes')
        .addSelect('release.updatedAt', 'updatedAt')
        .where(ownerClause, ownerParams)
        .andWhere('release.status = :status', { status: ReleaseStatus.DRAFT })
        .andWhere("release.reviewNotes IS NOT NULL AND BTRIM(release.reviewNotes) <> ''")
        .orderBy('release.updatedAt', 'DESC')
        .limit(6)
        .getRawMany<{
          releaseId: string;
          releaseTitle: string;
          reviewNotes: string;
          updatedAt: Date | string;
        }>(),
      this.releaseStoreRepository
        .createQueryBuilder('releaseStore')
        .innerJoin('releaseStore.release', 'release')
        .select('release.id', 'releaseId')
        .addSelect('release.title', 'releaseTitle')
        .addSelect('COUNT(releaseStore.id)', 'failedCount')
        .addSelect('MAX(releaseStore.updatedAt)', 'updatedAt')
        .where(ownerClause, ownerParams)
        .andWhere('releaseStore.deliveryStatus = :status', {
          status: ReleaseDeliveryStatus.FAILED,
        })
        .groupBy('release.id')
        .addGroupBy('release.title')
        .orderBy('MAX(releaseStore.updatedAt)', 'DESC')
        .limit(6)
        .getRawMany<{
          releaseId: string;
          releaseTitle: string;
          failedCount: string;
          updatedAt: Date | string;
        }>(),
      platform ? this.getReviewQueue() : Promise.resolve(null),
      platform ? this.getDeliveryQueue() : Promise.resolve(null),
    ]);

    const releasePipeline = this.zeroFillCounts(
      Object.values(ReleaseStatus),
      pipelineRows,
    );
    const deliveryByStatus = this.zeroFillCounts(
      Object.values(ReleaseDeliveryStatus),
      deliveryRows,
    );
    const deliveryTotal = deliveryByStatus.reduce(
      (sum, item) => sum + item.count,
      0,
    );
    const delivered =
      deliveryByStatus.find(
        (item) => item.status === ReleaseDeliveryStatus.DELIVERED,
      )?.count ?? 0;

    const actionItems: DashboardActionItemDto[] = [
      ...reviewFeedbackRows.map((row) => ({
        id: `review-${row.releaseId}`,
        releaseId: row.releaseId,
        releaseTitle: row.releaseTitle,
        kind: 'REVIEW_FEEDBACK' as const,
        message: row.reviewNotes,
        updatedAt: this.toIsoString(row.updatedAt),
      })),
      ...failedDeliveryRows.map((row) => {
        const failedCount = Number(row.failedCount);
        return {
          id: `delivery-${row.releaseId}`,
          releaseId: row.releaseId,
          releaseTitle: row.releaseTitle,
          kind: 'DELIVERY_FAILED' as const,
          message: `${failedCount} store ${failedCount === 1 ? 'delivery' : 'deliveries'} failed`,
          updatedAt: this.toIsoString(row.updatedAt),
        };
      }),
    ]
      .sort(
        (left, right) =>
          new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
      )
      .slice(0, 6);

    return {
      generatedAt: new Date().toISOString(),
      scope: platform ? 'platform' : 'own',
      reviewQueue,
      deliveryQueue,
      totals: {
        releases: Number(totals?.releases ?? 0),
        tracks: trackTotal,
        liveReleases: Number(totals?.liveReleases ?? 0),
        upcomingReleases: Number(totals?.upcomingReleases ?? 0),
      },
      releasePipeline,
      deliveryHealth: {
        total: deliveryTotal,
        deliveredRate:
          deliveryTotal === 0
            ? 0
            : Math.round((delivered / deliveryTotal) * 1000) / 10,
        byStatus: deliveryByStatus,
      },
      recentReleases: recentReleaseRows.map((row) =>
        this.normalizeRecentRelease(row),
      ),
      actionItems,
    };
  }

  private ownerScope({ workspaceId, artistId }: DashboardScope) {
    const clauses = [
      // A change to a live release is not a release of its own.
      'release.revisionOfId IS NULL',
      ...(workspaceId ? ['release.workspaceId = :workspaceId'] : []),
      ...(artistId ? [HAS_PRIMARY_ARTIST] : []),
    ];
    return {
      ownerClause: clauses.join(' AND '),
      ownerParams: { workspaceId, artistId },
    };
  }

  private async getDeliveryQueue(): Promise<DashboardDeliveryQueueDto> {
    const [counts, takedownRequests] = await Promise.all([
      this.deliveryRepository
        .createQueryBuilder('delivery')
        .innerJoin('delivery.partner', 'partner')
        .select('COUNT(*) FILTER (WHERE delivery.status = :failed)', 'needsAttention')
        .addSelect(
          'COUNT(*) FILTER (WHERE delivery.status = :sending AND partner.kind = :manual)',
          'waitingForUpload',
        )
        .addSelect('COUNT(*) FILTER (WHERE delivery.status IN (:...open))', 'inProgress')
        .setParameters({
          failed: DeliveryStatus.FAILED,
          sending: DeliveryStatus.SENDING,
          manual: DeliveryPartnerKind.MANUAL,
          open: [
            DeliveryStatus.QUEUED,
            DeliveryStatus.BUILDING,
            DeliveryStatus.SENDING,
            DeliveryStatus.SENT,
          ],
        })
        .getRawOne<{ needsAttention: string; waitingForUpload: string; inProgress: string }>(),
      this.releaseRepository
        .createQueryBuilder('release')
        .where('release.takedownRequestedAt IS NOT NULL')
        .andWhere('release.status IN (:...statuses)', {
          statuses: [ReleaseStatus.DELIVERED, ReleaseStatus.LIVE],
        })
        .getCount(),
    ]);
    return {
      needsAttention: Number(counts?.needsAttention ?? 0),
      waitingForUpload: Number(counts?.waitingForUpload ?? 0),
      inProgress: Number(counts?.inProgress ?? 0),
      takedownRequests,
    };
  }

  private async getReviewQueue(): Promise<DashboardReviewQueueDto> {
    const query = this.releaseRepository
      .createQueryBuilder('release')
      .where('release.status = :status', { status: ReleaseStatus.REVIEW });
    const [count, rows] = await Promise.all([
      query.clone().getCount(),
      query
        .clone()
        .leftJoin(User, 'submitter', 'submitter.id = release.submittedById')
        .select('release.id', 'releaseId')
        .addSelect('release.title', 'releaseTitle')
        .addSelect('submitter.name', 'submittedByName')
        .addSelect(
          'COALESCE(release.submittedAt, release.updatedAt)',
          'submittedAt',
        )
        .orderBy('COALESCE(release.submittedAt, release.updatedAt)', 'ASC')
        .limit(6)
        .getRawMany<{
          releaseId: string;
          releaseTitle: string;
          submittedByName: string | null;
          submittedAt: Date | string;
        }>(),
    ]);
    return {
      count,
      items: rows.map((row) => ({
        releaseId: row.releaseId,
        releaseTitle: row.releaseTitle,
        submittedByName: row.submittedByName,
        submittedAt: this.toIsoString(row.submittedAt),
      })),
    };
  }

  private getRecentReleases(scope: DashboardScope): Promise<RecentReleaseRow[]> {
    const { ownerClause, ownerParams } = this.ownerScope(scope);
    return this.releaseRepository
      .createQueryBuilder('release')
      .leftJoin('release.tracks', 'track')
      .leftJoin('release.releaseStores', 'releaseStore')
      .select('release.id', 'id')
      .addSelect('release.title', 'title')
      .addSelect('release.coverArtUrl', 'coverArtUrl')
      .addSelect('release.type', 'type')
      .addSelect('release.digitalReleaseDate', 'digitalReleaseDate')
      .addSelect('release.status', 'status')
      .addSelect('COUNT(DISTINCT track.id)', 'trackCount')
      .addSelect('COUNT(DISTINCT releaseStore.id)', 'storeCount')
      .addSelect('release.updatedAt', 'updatedAt')
      .where(ownerClause, ownerParams)
      .groupBy('release.id')
      .orderBy('release.updatedAt', 'DESC')
      .limit(6)
      .getRawMany<RecentReleaseRow>();
  }

  private zeroFillCounts<TStatus extends string>(
    statuses: TStatus[],
    rows: CountRow<TStatus>[],
  ): Array<{ status: TStatus; count: number }> {
    const counts = new Map(rows.map((row) => [row.status, Number(row.count)]));
    return statuses.map((status) => ({ status, count: counts.get(status) ?? 0 }));
  }

  private normalizeRecentRelease(row: RecentReleaseRow): DashboardReleaseDto {
    return {
      id: row.id,
      title: row.title,
      coverArtUrl: row.coverArtUrl,
      type: row.type,
      digitalReleaseDate: row.digitalReleaseDate,
      status: row.status,
      trackCount: Number(row.trackCount),
      storeCount: Number(row.storeCount),
      updatedAt: this.toIsoString(row.updatedAt),
    };
  }

  private toIsoString(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  }
}
