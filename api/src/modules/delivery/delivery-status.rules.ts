import {
  DeliveryStatus,
  DeliveryType,
  InboundStatus,
} from '../../constants/delivery.constants';
import { ReleaseStatus } from '../../constants/release.constants';
import { ReleaseDeliveryStatus } from '../../constants/store.constants';

/**
 * The status rules of delivery (spec section 3), as plain functions:
 *
 * | Event                         | Release                         | Stores on that delivery |
 * | Approve                       | APPROVED → DELIVERING           | QUEUED                  |
 * | Package sent                  | stays DELIVERING                | IN_PROGRESS             |
 * | Partner accepts               | DELIVERED when all acknowledged | DELIVERED               |
 * | First store reports live      | LIVE                            | LIVE                    |
 * | Partner or store rejects      | stays DELIVERING                | FAILED                  |
 * | Takedown approved             | TAKEDOWN_REQUESTED              | TAKEDOWN_REQUESTED      |
 * | Takedown confirmed everywhere | TAKENDOWN                       | TAKEN_DOWN              |
 */

/** What a store shows once a delivery for it is queued. */
export function storeStatusWhenQueued(type: DeliveryType): ReleaseDeliveryStatus {
  return type === DeliveryType.TAKEDOWN
    ? ReleaseDeliveryStatus.TAKEDOWN_REQUESTED
    : ReleaseDeliveryStatus.QUEUED;
}

/** What a store shows once the partner has the package. */
export function storeStatusWhenSent(type: DeliveryType): ReleaseDeliveryStatus {
  return type === DeliveryType.TAKEDOWN
    ? ReleaseDeliveryStatus.TAKEDOWN_REQUESTED
    : ReleaseDeliveryStatus.IN_PROGRESS;
}

// A store never moves back along this line because a slower message arrives late.
const PROGRESS: ReleaseDeliveryStatus[] = [
  ReleaseDeliveryStatus.PENDING,
  ReleaseDeliveryStatus.QUEUED,
  ReleaseDeliveryStatus.IN_PROGRESS,
  ReleaseDeliveryStatus.DELIVERED,
  ReleaseDeliveryStatus.LIVE,
];

/** The status of a store after a partner or a store says something about it. */
export function nextStoreStatus(
  current: ReleaseDeliveryStatus,
  inbound: InboundStatus,
  type: DeliveryType,
): ReleaseDeliveryStatus {
  if (inbound === 'TAKEN_DOWN') return ReleaseDeliveryStatus.TAKEN_DOWN;
  if (inbound === 'REJECTED' || inbound === 'FAILED') {
    // A refused takedown leaves the release where it was: still to be taken down.
    return type === DeliveryType.TAKEDOWN ? current : ReleaseDeliveryStatus.FAILED;
  }
  if (type === DeliveryType.TAKEDOWN) return current;

  const target =
    inbound === 'LIVE'
      ? ReleaseDeliveryStatus.LIVE
      : inbound === 'ACCEPTED'
        ? ReleaseDeliveryStatus.DELIVERED
        : ReleaseDeliveryStatus.IN_PROGRESS;
  // A store that failed earlier and is now accepted has recovered.
  if (current === ReleaseDeliveryStatus.FAILED) return target;
  const from = PROGRESS.indexOf(current);
  return from > PROGRESS.indexOf(target) ? current : target;
}

/** The status of a delivery after an update about all of it or one of its stores. */
export function nextDeliveryStatus(
  current: DeliveryStatus,
  inbound: InboundStatus,
  wholeDelivery: boolean,
): DeliveryStatus {
  if (current === DeliveryStatus.CANCELLED) return current;
  switch (inbound) {
    case 'ACCEPTED':
    case 'LIVE':
    case 'TAKEN_DOWN':
      return DeliveryStatus.ACKNOWLEDGED;
    case 'REJECTED':
    case 'FAILED':
      // One store refusing does not fail what the others accepted.
      return wholeDelivery ? DeliveryStatus.FAILED : current;
    default:
      return current;
  }
}

export interface ReleaseDeliveryFacts {
  deliveries: Array<{ type: DeliveryType; status: DeliveryStatus }>;
  stores: ReleaseDeliveryStatus[];
}

/**
 * The status a release should have given its deliveries and stores. A failed
 * delivery never moves a release back; it stays where it is until an admin acts.
 */
export function releaseStatusAfter(
  current: ReleaseStatus,
  facts: ReleaseDeliveryFacts,
): ReleaseStatus {
  if (current === ReleaseStatus.TAKEDOWN_REQUESTED) {
    const affected = facts.stores.filter(
      (status) =>
        status === ReleaseDeliveryStatus.TAKEDOWN_REQUESTED ||
        status === ReleaseDeliveryStatus.TAKEN_DOWN,
    );
    const allDown =
      affected.length > 0 &&
      affected.every((status) => status === ReleaseDeliveryStatus.TAKEN_DOWN);
    return allDown ? ReleaseStatus.TAKENDOWN : current;
  }

  const delivering =
    current === ReleaseStatus.DELIVERING || current === ReleaseStatus.DELIVERED;
  if (delivering && facts.stores.includes(ReleaseDeliveryStatus.LIVE)) {
    return ReleaseStatus.LIVE;
  }

  if (current === ReleaseStatus.DELIVERING) {
    const outbound = facts.deliveries.filter(
      (delivery) =>
        delivery.type !== DeliveryType.TAKEDOWN &&
        delivery.status !== DeliveryStatus.CANCELLED,
    );
    const allAcknowledged =
      outbound.length > 0 &&
      outbound.every((delivery) => delivery.status === DeliveryStatus.ACKNOWLEDGED);
    return allAcknowledged ? ReleaseStatus.DELIVERED : current;
  }
  return current;
}

/** Whether a delivery may move from one status to another. */
export { DELIVERY_TRANSITIONS } from '../../constants/delivery.constants';
