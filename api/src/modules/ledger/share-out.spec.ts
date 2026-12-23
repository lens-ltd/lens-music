import { parseDecimal, roundToWhole } from '../../helpers/money';
import { Sale, shareOut } from './share-out';

/** The same numbers on every run. */
const randomFrom = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};
const exact = (text: string) => parseDecimal(text) as bigint;
const sum = (amounts: bigint[]) => amounts.reduce((all, amount) => all + amount, 0n);

describe('sharing out sales', () => {
  it('never makes or loses a unit, and is never more than one unit off for anyone', () => {
    const random = randomFrom(7);
    for (let round = 0; round < 500; round += 1) {
      const sales: Sale[] = Array.from({ length: 1 + Math.floor(random() * 40) }, () => ({
        parts: [[10_000], [5000, 5000], [3333, 3333, 3334], [1, 9999]][Math.floor(random() * 4)].map((basisPoints, index) => ({
          owner: `owner ${(index + Math.floor(random() * 5)) % 5} ${index}`,
          basisPoints,
        })),
        releaseId: `release ${Math.floor(random() * 6)}`,
        trackId: random() < 0.2 ? null : `track ${Math.floor(random() * 9)}`,
        basisPoints: [0, 1000, 1500, 3333, 10_000][Math.floor(random() * 5)],
        // Returns are below zero.
        net: BigInt(Math.floor((random() - 0.2) * 1e15)),
      }));
      const shares = shareOut(sales);
      expect(sum(shares.map(({ amount }) => amount))).toBe(roundToWhole(sum(sales.map(({ net }) => net))));
      for (const owner of new Set(sales.flatMap(({ parts }) => parts.map((part) => part.owner)))) {
        const got = sum(shares.filter((share) => share.owner === owner).map(({ amount }) => amount)) * exact('1');
        const due = sum(
          sales.flatMap(({ net, basisPoints, parts }) =>
            parts
              .filter((part) => part.owner === owner)
              .map((part) => (net * BigInt(10_000 - basisPoints) * BigInt(part.basisPoints)) / 100_000_000n),
          ),
        );
        const off = got - due;
        expect(off < 0n ? -off : off).toBeLessThan(exact('1.000001'));
      }
    }
  });

  it('does not take the small change of many songs from one holder', () => {
    const sales = Array.from({ length: 100 }, (_, index) => ({
      parts: [{ owner: 'artist', basisPoints: 10_000 }], releaseId: 'album', trackId: `song ${index}`, basisPoints: 1500, net: exact('0.4'),
    }));
    const lens = shareOut(sales).filter(({ owner }) => owner === null);
    expect(sum(lens.map(({ amount }) => amount))).toBe(6n);
  });

  it('has nothing to share out of nothing', () => expect(shareOut([])).toEqual([]));
});
