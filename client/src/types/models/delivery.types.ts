export type DeliveryPartnerKind = 'MANUAL' | 'DDEX_SFTP' | 'REST';
export type DeliveryType = 'INSERT' | 'UPDATE' | 'TAKEDOWN';
export type DeliveryStatus =
  | 'QUEUED'
  | 'BUILDING'
  | 'SENDING'
  | 'SENT'
  | 'ACKNOWLEDGED'
  | 'FAILED'
  | 'CANCELLED';

/** What a partner or store says about a delivery, recorded by hand for a manual partner. */
export type InboundStatus =
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PROCESSING'
  | 'LIVE'
  | 'TAKEN_DOWN'
  | 'FAILED';

/** A store as the release's owner reads it. */
export type StoreLineState =
  | 'NOT_SENT'
  | 'QUEUED'
  | 'PROCESSING'
  | 'LIVE'
  | 'NEEDS_ATTENTION'
  | 'REMOVING'
  | 'REMOVED';

export interface DeliveryError {
  message: string;
  stage?: string;
  details?: unknown;
}

export interface DeliveryPartnerRef {
  id: string;
  name: string;
  slug: string;
  kind: DeliveryPartnerKind;
  isSandbox: boolean;
}

export interface DeliveryListItem {
  id: string;
  type: DeliveryType;
  status: DeliveryStatus;
  attempt: number;
  storeIds: string[];
  queuedAt: string | null;
  sentAt: string | null;
  acknowledgedAt: string | null;
  error: DeliveryError | null;
  createdAt: string;
  release: { id: string; title: string; upc?: string | null; coverArtUrl?: string | null } | null;
  partner: DeliveryPartnerRef | null;
}

export interface DeliveryStoreLine {
  id: string;
  name: string;
  slug: string;
  deliveryStatus: string;
  /** False when a later delivery has since changed this store. */
  isCurrent: boolean;
  message: string | null;
  storeUrl: string | null;
  liveAt: string | null;
  takenDownAt: string | null;
}

export interface DeliveryEventItem {
  id: string;
  kind: string;
  source: string;
  message: string | null;
  occurredAt: string;
  store: { id: string; name: string } | null;
  actor: { id: string; name: string } | null;
}

export interface DeliveryDetail {
  id: string;
  type: DeliveryType;
  status: DeliveryStatus;
  attempt: number;
  messageId: string | null;
  batchId: string | null;
  partnerReleaseId: string | null;
  hasPackage: boolean;
  packageSizeBytes: number | null;
  error: DeliveryError | null;
  queuedAt: string | null;
  sentAt: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  requestedBy: { id: string; name: string } | null;
  partner: DeliveryPartnerRef;
  release: {
    id: string;
    title: string;
    upc?: string | null;
    status: string;
    coverArtUrl?: string | null;
    digitalReleaseDate?: string | null;
  } | null;
  stores: DeliveryStoreLine[];
  events: DeliveryEventItem[];
}

export interface DeliverySummary {
  byStatus: Record<DeliveryStatus, number>;
  needsAttention: number;
  waitingForUpload: number;
  inProgress: number;
  takedownRequests: number;
}

export interface TakedownRequestItem {
  releaseId: string;
  title: string;
  upc: string | null;
  status: string;
  coverArtUrl: string | null;
  requestedAt: string;
  requestedById: string | null;
  reason: string | null;
  owner: { id: string; name: string } | null;
}

export interface ReleaseDeliveryView {
  releaseId: string;
  releaseStatus: string;
  stores: Array<{
    storeId: string;
    name: string;
    slug: string;
    state: StoreLineState;
    storeUrl: string | null;
    liveAt: string | null;
    takenDownAt: string | null;
    /** Staff only. */
    deliveryStatus?: string;
    message?: string | null;
  }>;
  takedown: {
    requestedAt: string | null;
    reason: string | null;
    canRequest: boolean;
    awaitingDecision: boolean;
  };
  /** Staff only. */
  deliveries?: Array<{
    id: string;
    type: DeliveryType;
    status: DeliveryStatus;
    partnerName: string;
    createdAt: string;
    error: string | null;
  }>;
}

export interface DeliveryIssue {
  code: string;
  message: string;
}

/** How a partner is reached. Never a credential. */
export interface PartnerConnection {
  host: string;
  port: number;
  username: string;
  basePath: string;
  ackPath: string;
  hostKey: string;
  baseUrl: string;
}

export interface DeliveryPartner {
  id: string;
  slug: string;
  name: string;
  kind: DeliveryPartnerKind;
  ernVersion: string | null;
  recipientDpid: string | null;
  /** The name of the environment variable that holds the credential. */
  secretRef: string | null;
  connection: { [Key in keyof PartnerConnection]: PartnerConnection[Key] | null };
  isSandbox: boolean;
  isActive: boolean;
  /** Whether Lens can deliver to this kind of partner today. */
  isDeliverable: boolean;
  /** Files from the partner that could not be read. */
  unreadableFiles: number;
  lastSentAt: string | null;
  stores: Array<{ id: string; name: string; slug: string }>;
}

export interface StoreRouteLine {
  storeId: string;
  name: string;
  slug: string;
  isActive: boolean;
  route: {
    id: string;
    partnerId: string;
    partnerName: string;
    partnerKind: DeliveryPartnerKind;
    partnerStoreCode: string | null;
    isSandbox: boolean;
  } | null;
}

export interface CreatePartnerPayload {
  slug: string;
  name: string;
  kind: DeliveryPartnerKind;
  recipientDpid?: string;
  secretRef?: string;
}

export interface UpdatePartnerPayload {
  name?: string;
  recipientDpid?: string;
  secretRef?: string;
  connection?: Partial<PartnerConnection>;
  isSandbox?: boolean;
  isActive?: boolean;
}

export interface RecordDeliveryStatusPayload {
  status: InboundStatus;
  storeId?: string;
  storeUrl?: string;
  message?: string;
}

interface Envelope<T> {
  message: string;
  data: T;
}

export type DeliveryListResponse = Envelope<{
  rows: DeliveryListItem[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
}>;
export type DeliveryDetailResponse = Envelope<DeliveryDetail>;
export type DeliverySummaryResponse = Envelope<DeliverySummary>;
export type TakedownRequestsResponse = Envelope<TakedownRequestItem[]>;
export type ReleaseDeliveryResponse = Envelope<ReleaseDeliveryView>;
export type DeliveryIssuesResponse = Envelope<DeliveryIssue[]>;
export type DeliveryPartnersResponse = Envelope<DeliveryPartner[]>;
export type StoreRoutesResponse = Envelope<StoreRouteLine[]>;
