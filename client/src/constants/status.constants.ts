/**
 * The one place a status becomes a colour (spec section 8, "Status pills").
 * No page picks a status colour itself: it renders <StatusBadge status=… />.
 */
export type StatusTone = 'neutral' | 'pending' | 'info' | 'success' | 'danger';

const TONES: Record<StatusTone, readonly string[]> = {
  // Gray: nothing is happening, or it is over.
  neutral: [
    'DRAFT',
    'TAKENDOWN',
    'TAKEN_DOWN',
    'REMOVED',
    'NOT_SENT',
    'QUEUED',
    'NOT_VERIFIED',
    'INACTIVE',
    'REVOKED',
    'CANCELLED',
    'EXPIRED',
    'CLOSED',
  ],
  // Orange: waiting on someone.
  pending: [
    'TAKEDOWN_REQUESTED',
    'REMOVING',
    'NEEDS_ATTENTION',
    'NEEDS_INFO',
    'PENDING',
    'PENDING_VERIFICATION',
    'REQUESTED',
  ],
  // Blue: moving through review and delivery.
  info: [
    'VALIDATED',
    'REVIEW',
    'APPROVED',
    'DELIVERING',
    'IN_PROGRESS',
    'PROCESSING',
    'BUILDING',
    'SENDING',
    'SENT',
    'WAITING',
    'IMPORTING',
  ],
  // Green: done and good.
  success: [
    'DELIVERED',
    'LIVE',
    'VERIFIED',
    'ACTIVE',
    'PAID',
    'COMPLETED',
    'ACCEPTED',
    'ACKNOWLEDGED',
    'IMPORTED',
  ],
  // Red: done and bad.
  danger: ['FAILED', 'REJECTED', 'DECLINED', 'ERROR'],
};

const TONE_BY_STATUS = new Map<string, StatusTone>(
  (Object.entries(TONES) as [StatusTone, readonly string[]][]).flatMap(
    ([tone, statuses]) => statuses.map((status) => [status, tone] as const),
  ),
);

export const getStatusTone = (status?: string): StatusTone =>
  TONE_BY_STATUS.get(String(status ?? '').toUpperCase()) ?? 'neutral';

const TONE_FILL: Record<StatusTone, string> = {
  neutral: 'bg-(--status-neutral)',
  pending: 'bg-(--status-pending)',
  info: 'bg-(--status-info)',
  success: 'bg-(--status-success)',
  danger: 'bg-(--status-danger)',
};

/** A solid pill: 22px high, 8px side padding, 12px regular, white text, no border, icon or dot. */
export const getStatusToneClassName = (tone: StatusTone): string =>
  `inline-flex h-[22px] w-fit items-center whitespace-nowrap rounded-md px-2 type-label text-white ${TONE_FILL[tone]}`;

/** i18n key for a status label, e.g. `status.in_progress`. */
export const getStatusLabelKey = (status?: string): string =>
  status ? `status.${status.toLowerCase()}` : '';
