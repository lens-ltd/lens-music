/** How a partner is reached. */
export enum DeliveryPartnerKind {
  /** A package an admin downloads and uploads by hand. */
  MANUAL = 'MANUAL',
  DDEX_SFTP = 'DDEX_SFTP',
  REST = 'REST',
}

export enum DeliveryType {
  INSERT = 'INSERT',
  UPDATE = 'UPDATE',
  TAKEDOWN = 'TAKEDOWN',
}

/**
 * QUEUED → BUILDING → SENDING → SENT → ACKNOWLEDGED, or FAILED from any
 * step, or CANCELLED before SENDING.
 */
export enum DeliveryStatus {
  QUEUED = 'QUEUED',
  BUILDING = 'BUILDING',
  SENDING = 'SENDING',
  SENT = 'SENT',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export const DELIVERY_TRANSITIONS: Readonly<Record<DeliveryStatus, readonly DeliveryStatus[]>> = {
  [DeliveryStatus.QUEUED]: [DeliveryStatus.BUILDING, DeliveryStatus.FAILED, DeliveryStatus.CANCELLED],
  [DeliveryStatus.BUILDING]: [DeliveryStatus.SENDING, DeliveryStatus.FAILED, DeliveryStatus.CANCELLED],
  [DeliveryStatus.SENDING]: [DeliveryStatus.SENT, DeliveryStatus.FAILED],
  [DeliveryStatus.SENT]: [DeliveryStatus.ACKNOWLEDGED, DeliveryStatus.FAILED],
  [DeliveryStatus.ACKNOWLEDGED]: [DeliveryStatus.FAILED],
  // A retry starts the same delivery again.
  [DeliveryStatus.FAILED]: [DeliveryStatus.QUEUED, DeliveryStatus.CANCELLED],
  [DeliveryStatus.CANCELLED]: [],
};

/** Deliveries still on their way: a new one for the same release and partner waits for these. */
export const OPEN_DELIVERY_STATUSES: readonly DeliveryStatus[] = [
  DeliveryStatus.QUEUED,
  DeliveryStatus.BUILDING,
  DeliveryStatus.SENDING,
];

/** Where a delivery event came from. */
export enum DeliveryEventSource {
  ACK_FILE = 'ACK_FILE',
  WEBHOOK = 'WEBHOOK',
  POLL = 'POLL',
  SYSTEM = 'SYSTEM',
  ADMIN = 'ADMIN',
  /** A release that was delivered before Lens kept delivery records. */
  IMPORT = 'IMPORT',
}

export enum PartnerEntityType {
  LABEL = 'LABEL',
  ARTIST = 'ARTIST',
  RELEASE = 'RELEASE',
  TRACK = 'TRACK',
}

/** What a partner or store says about a delivery. */
export type InboundStatus =
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PROCESSING'
  | 'LIVE'
  | 'TAKEN_DOWN'
  | 'FAILED';

/** The partner every store is routed to until a real one is signed. */
export const MANUAL_PARTNER_SLUG = 'manual';

export const DELIVERY_JOB = 'delivery.run';
