import { DeliveryType } from '../../constants/delivery.constants';
import { ReleaseType } from '../../constants/release.constants';
import { buildErnFixture, GOLDEN_FIXTURES } from '../ddex/testing/ern-fixtures';
import { deliveryContentHash, deliveryIdempotencyKey } from './delivery-content-hash';
import { batchIdFor, resourceFileName } from './packaging/ddex-package.builder';

const fixture = () => buildErnFixture(GOLDEN_FIXTURES['album-two-discs']);
const key = (contentHash: string, overrides: Partial<Parameters<typeof deliveryIdempotencyKey>[0]> = {}) =>
  deliveryIdempotencyKey({
    releaseId: 'release-0001',
    partnerId: 'partner-1',
    type: DeliveryType.INSERT,
    storeIds: ['store-b', 'store-a'],
    contentHash,
    ...overrides,
  });

describe('delivery idempotency', () => {
  it('gives an unchanged release the same key, so a resend is a no-op', () => {
    const first = fixture();
    const second = fixture();
    expect(deliveryContentHash(first, first.deals)).toBe(deliveryContentHash(second, second.deals));
    expect(key(deliveryContentHash(first, first.deals))).toBe(
      key(deliveryContentHash(second, second.deals)),
    );
  });

  it('does not depend on the order of stores, credits or deals', () => {
    const first = fixture();
    const second = fixture();
    second.deals.reverse();
    for (const credits of second.trackContributorsMap.values()) credits.reverse();
    const hash = deliveryContentHash(first, first.deals);
    expect(deliveryContentHash(second, second.deals)).toBe(hash);
    expect(key(hash, { storeIds: ['store-a', 'store-b'] })).toBe(key(hash));
  });

  it('changes when the metadata changes', () => {
    const base = fixture();
    const hash = deliveryContentHash(base, base.deals);
    const retitled = fixture();
    retitled.release.title = 'Another title';
    expect(deliveryContentHash(retitled, retitled.deals)).not.toBe(hash);
    const retyped = fixture();
    retyped.release.type = ReleaseType.EP;
    expect(deliveryContentHash(retyped, retyped.deals)).not.toBe(hash);
    const redated = fixture();
    redated.deals[0].startDate = '2027-02-01';
    expect(deliveryContentHash(redated, redated.deals)).not.toBe(hash);
  });

  it('changes when a file changes', () => {
    const base = fixture();
    const hash = deliveryContentHash(base, base.deals);
    const replaced = fixture();
    replaced.tracks[0].audioFiles = [
      { isPrimary: true, checksumSha256: 'f'.repeat(64), storagePath: 'x' } as never,
    ];
    expect(deliveryContentHash(replaced, replaced.deals)).not.toBe(hash);
  });

  it('keeps partners, kinds of delivery and separate takedowns apart', () => {
    const data = fixture();
    const hash = deliveryContentHash(data, data.deals);
    const base = key(hash);
    expect(key(hash, { partnerId: 'partner-2' })).not.toBe(base);
    expect(key(hash, { type: DeliveryType.UPDATE })).not.toBe(base);
    expect(key(hash, { storeIds: ['store-a'] })).not.toBe(base);
    expect(key(hash, { type: DeliveryType.TAKEDOWN, nonce: '2027-06-30T00:00:00.000Z' })).not.toBe(
      key(hash, { type: DeliveryType.TAKEDOWN, nonce: '2028-01-01T00:00:00.000Z' }),
    );
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('package names', () => {
  it('names a batch by the time it was built', () => {
    expect(batchIdFor(new Date('2026-12-21T18:45:00.123Z'))).toBe('20261221T184500123');
  });

  it('names a resource by UPC, disc and track', () => {
    expect(resourceFileName('0731234567898', 1, 3, 'wav')).toBe('0731234567898_01_003.wav');
    expect(resourceFileName('0731234567898', 2, 12, 'flac')).toBe('0731234567898_02_012.flac');
  });
});
