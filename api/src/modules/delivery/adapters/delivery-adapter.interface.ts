import { DeliveryPartnerKind, InboundStatus } from '../../../constants/delivery.constants';
import { ReleaseTerritoryMode } from '../../../constants/release.constants';
import { Deal } from '../../../entities/deal.entity';
import { Delivery } from '../../../entities/delivery.entity';
import { DeliveryPartner } from '../../../entities/delivery-partner.entity';
import { Release } from '../../../entities/release.entity';
import { StoreRoute } from '../../../entities/store-route.entity';

/** Where a release is offered. */
export interface TerritoryScope {
  mode: ReleaseTerritoryMode;
  /** ISO 3166-1 alpha-2 codes; empty when the mode is WORLDWIDE. */
  codes: string[];
}

/** Something that stops a delivery, in words an admin can act on. */
export interface DeliveryIssue {
  code: string;
  message: string;
}

/** Reads the bytes of a master or of the cover art. */
export interface AssetLocator {
  /** A readable URL for the primary audio file of a track. */
  audioUrl(trackId: string): string | undefined;
  coverUrl(): string | undefined;
}

/** Everything an adapter needs to send one release to one partner. */
export interface DeliveryContext {
  /** With tracks, audio files, contributors, labels and genres loaded. */
  release: Release;
  partner: DeliveryPartner;
  /** The stores this delivery covers. */
  stores: StoreRoute[];
  territories: TerritoryScope;
  /** From the deals generator; never entered by an artist. */
  deals: Deal[];
  assets: AssetLocator;
  delivery: Delivery;
}

export interface DeliveryReceipt {
  /** The message id the partner will quote back. */
  messageId?: string;
  batchId?: string;
  partnerReleaseId?: string;
  /** Where the built package is kept. */
  packageKey?: string;
  packageSizeBytes?: number;
  /**
   * True when the partner has the package. False for a manual package, which
   * is only sent once an admin says so.
   */
  sent: boolean;
  /** Updates known at once, e.g. a REST partner that answers in the call. */
  updates?: StatusUpdate[];
}

export interface StatusUpdate {
  deliveryId?: string;
  /** The id Lens gave the message, quoted back by the partner. */
  messageId?: string;
  partnerReleaseId?: string;
  /** Absent when the update covers the whole delivery. */
  storeSlug?: string;
  status: InboundStatus;
  storeUrl?: string;
  message?: string;
  occurredAt: Date;
  raw: unknown;
}

/** A file on a partner's server. */
export interface RemoteFile {
  name: string;
  sizeBytes: number;
  /** In seconds since 1970. */
  modifiedAt: number;
}

export interface ReportPeriod {
  from: string;
  to: string;
}

export interface ReportFile {
  name: string;
  content: Buffer;
}

export interface DeliveryAdapter {
  readonly kind: `${DeliveryPartnerKind}`;
  /** Partner-specific checks beyond release validation. Empty means deliverable. */
  validate(ctx: DeliveryContext): Promise<DeliveryIssue[]>;
  /** First delivery. */
  deliver(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  /** Metadata or asset change. */
  update(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  takedown(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  /** Pull-based status for partners without push. */
  pollStatus(delivery: Delivery): Promise<StatusUpdate[]>;
  /** Hands over each file the partner left that is not known yet. */
  fetchInbound?(
    partner: DeliveryPartner,
    isKnown: (file: RemoteFile) => boolean,
    keep: (file: RemoteFile & { content: Buffer }) => Promise<void>,
  ): Promise<void>;
  /** Sales or statement files for a period. */
  fetchReports?(period: ReportPeriod): Promise<ReportFile[]>;
}

/** A failure the queue should not retry: the release or the setup is wrong. */
export class DeliveryBlockedError extends Error {
  constructor(
    message: string,
    readonly stage: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'DeliveryBlockedError';
  }
}
