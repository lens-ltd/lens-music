import {
  DELIVERY_TRANSITIONS,
  DeliveryStatus,
  DeliveryType,
} from '../../constants/delivery.constants';
import { ReleaseStatus } from '../../constants/release.constants';
import { ReleaseDeliveryStatus as Store } from '../../constants/store.constants';
import { transition } from '../releases/release-transitions';
import {
  nextDeliveryStatus,
  nextStoreStatus,
  releaseStatusAfter,
  storeStatusWhenQueued,
  storeStatusWhenSent,
} from './delivery-status.rules';

const insert = (status: DeliveryStatus) => ({ type: DeliveryType.INSERT, status });

/** Applies the rule through `transition()`, as the service does. */
const move = (from: ReleaseStatus, facts: Parameters<typeof releaseStatusAfter>[1]) => {
  const release = { status: from };
  const to = releaseStatusAfter(from, facts);
  if (to !== from) transition(release, to);
  return release.status;
};

describe('delivery status rules (spec section 3)', () => {
  it('approve: the release starts delivering and its stores are queued', () => {
    const release = { status: ReleaseStatus.APPROVED };
    transition(release, ReleaseStatus.DELIVERING);
    expect(release.status).toBe(ReleaseStatus.DELIVERING);
    expect(storeStatusWhenQueued(DeliveryType.INSERT)).toBe(Store.QUEUED);
  });

  it('package sent: the release stays delivering and its stores are in progress', () => {
    expect(storeStatusWhenSent(DeliveryType.INSERT)).toBe(Store.IN_PROGRESS);
    expect(
      move(ReleaseStatus.DELIVERING, {
        deliveries: [insert(DeliveryStatus.SENT)],
        stores: [Store.IN_PROGRESS],
      }),
    ).toBe(ReleaseStatus.DELIVERING);
  });

  it('partner accepts: stores are delivered, the release once every delivery is acknowledged', () => {
    expect(nextStoreStatus(Store.IN_PROGRESS, 'ACCEPTED', DeliveryType.INSERT)).toBe(Store.DELIVERED);
    expect(nextDeliveryStatus(DeliveryStatus.SENT, 'ACCEPTED', true)).toBe(DeliveryStatus.ACKNOWLEDGED);

    expect(
      move(ReleaseStatus.DELIVERING, {
        deliveries: [insert(DeliveryStatus.ACKNOWLEDGED), insert(DeliveryStatus.SENT)],
        stores: [Store.DELIVERED, Store.IN_PROGRESS],
      }),
    ).toBe(ReleaseStatus.DELIVERING);
    expect(
      move(ReleaseStatus.DELIVERING, {
        deliveries: [insert(DeliveryStatus.ACKNOWLEDGED), insert(DeliveryStatus.ACKNOWLEDGED)],
        stores: [Store.DELIVERED, Store.DELIVERED],
      }),
    ).toBe(ReleaseStatus.DELIVERED);
  });

  it('ignores a cancelled delivery when deciding the release is delivered', () => {
    expect(
      move(ReleaseStatus.DELIVERING, {
        deliveries: [insert(DeliveryStatus.ACKNOWLEDGED), insert(DeliveryStatus.CANCELLED)],
        stores: [Store.DELIVERED],
      }),
    ).toBe(ReleaseStatus.DELIVERED);
  });

  it('first store live: the store and the release are live', () => {
    expect(nextStoreStatus(Store.DELIVERED, 'LIVE', DeliveryType.INSERT)).toBe(Store.LIVE);
    const facts = {
      deliveries: [insert(DeliveryStatus.ACKNOWLEDGED), insert(DeliveryStatus.SENT)],
      stores: [Store.LIVE, Store.IN_PROGRESS],
    };
    expect(move(ReleaseStatus.DELIVERING, facts)).toBe(ReleaseStatus.LIVE);
    expect(move(ReleaseStatus.DELIVERED, facts)).toBe(ReleaseStatus.LIVE);
  });

  it('rejection: the store fails and the release stays delivering', () => {
    expect(nextStoreStatus(Store.IN_PROGRESS, 'REJECTED', DeliveryType.INSERT)).toBe(Store.FAILED);
    expect(nextDeliveryStatus(DeliveryStatus.SENT, 'REJECTED', true)).toBe(DeliveryStatus.FAILED);
    // One store refusing does not fail the delivery the others accepted.
    expect(nextDeliveryStatus(DeliveryStatus.ACKNOWLEDGED, 'REJECTED', false)).toBe(
      DeliveryStatus.ACKNOWLEDGED,
    );
    expect(
      move(ReleaseStatus.DELIVERING, {
        deliveries: [insert(DeliveryStatus.FAILED)],
        stores: [Store.FAILED],
      }),
    ).toBe(ReleaseStatus.DELIVERING);
  });

  it('a failed delivery never sends a release back to draft', () => {
    for (const status of Object.values(ReleaseStatus)) {
      const after = releaseStatusAfter(status, {
        deliveries: [insert(DeliveryStatus.FAILED)],
        stores: [Store.FAILED],
      });
      expect(after).toBe(status);
    }
  });

  it('takedown approved: the release and its stores await takedown', () => {
    const release = { status: ReleaseStatus.LIVE };
    transition(release, ReleaseStatus.TAKEDOWN_REQUESTED);
    expect(release.status).toBe(ReleaseStatus.TAKEDOWN_REQUESTED);
    expect(storeStatusWhenQueued(DeliveryType.TAKEDOWN)).toBe(Store.TAKEDOWN_REQUESTED);
    expect(storeStatusWhenSent(DeliveryType.TAKEDOWN)).toBe(Store.TAKEDOWN_REQUESTED);
    // The partner accepting the takedown message is not the store taking it down.
    expect(nextStoreStatus(Store.TAKEDOWN_REQUESTED, 'ACCEPTED', DeliveryType.TAKEDOWN)).toBe(
      Store.TAKEDOWN_REQUESTED,
    );
  });

  it('takedown confirmed everywhere: the release is taken down', () => {
    expect(nextStoreStatus(Store.TAKEDOWN_REQUESTED, 'TAKEN_DOWN', DeliveryType.TAKEDOWN)).toBe(
      Store.TAKEN_DOWN,
    );
    const takedown = { type: DeliveryType.TAKEDOWN, status: DeliveryStatus.ACKNOWLEDGED };
    expect(
      move(ReleaseStatus.TAKEDOWN_REQUESTED, {
        deliveries: [takedown],
        stores: [Store.TAKEN_DOWN, Store.TAKEDOWN_REQUESTED],
      }),
    ).toBe(ReleaseStatus.TAKEDOWN_REQUESTED);
    expect(
      move(ReleaseStatus.TAKEDOWN_REQUESTED, {
        deliveries: [takedown],
        // A store the release never reached does not hold the takedown open.
        stores: [Store.TAKEN_DOWN, Store.TAKEN_DOWN, Store.PENDING],
      }),
    ).toBe(ReleaseStatus.TAKENDOWN);
  });

  it('does not move a store backwards when a slower message arrives late', () => {
    expect(nextStoreStatus(Store.LIVE, 'ACCEPTED', DeliveryType.INSERT)).toBe(Store.LIVE);
    expect(nextStoreStatus(Store.LIVE, 'PROCESSING', DeliveryType.INSERT)).toBe(Store.LIVE);
    expect(nextStoreStatus(Store.DELIVERED, 'PROCESSING', DeliveryType.INSERT)).toBe(Store.DELIVERED);
    expect(nextStoreStatus(Store.FAILED, 'ACCEPTED', DeliveryType.UPDATE)).toBe(Store.DELIVERED);
  });

  it('allows the delivery steps in order, failure from any step, and a retry', () => {
    const allowed = (from: DeliveryStatus, to: DeliveryStatus) =>
      DELIVERY_TRANSITIONS[from].includes(to);
    const steps = [
      DeliveryStatus.QUEUED,
      DeliveryStatus.BUILDING,
      DeliveryStatus.SENDING,
      DeliveryStatus.SENT,
      DeliveryStatus.ACKNOWLEDGED,
    ];
    steps.slice(1).forEach((to, index) => expect(allowed(steps[index], to)).toBe(true));
    steps.forEach((from) => expect(allowed(from, DeliveryStatus.FAILED)).toBe(true));
    expect(allowed(DeliveryStatus.FAILED, DeliveryStatus.QUEUED)).toBe(true);
    // Cancelled before sending only.
    expect(allowed(DeliveryStatus.QUEUED, DeliveryStatus.CANCELLED)).toBe(true);
    expect(allowed(DeliveryStatus.BUILDING, DeliveryStatus.CANCELLED)).toBe(true);
    expect(allowed(DeliveryStatus.SENDING, DeliveryStatus.CANCELLED)).toBe(false);
    expect(allowed(DeliveryStatus.SENT, DeliveryStatus.CANCELLED)).toBe(false);
    expect(DELIVERY_TRANSITIONS[DeliveryStatus.CANCELLED]).toEqual([]);
  });
});
