import { allocate } from '../../helpers/money';

const FULL = 10_000n;

/** One song's sales. */
export interface Sale {
  /** Who gets what is left once Lens has its share, in hundredths of a percent that add up to 100%. */
  parts: Array<{ owner: string; basisPoints: number }>;
  releaseId: string;
  trackId: string | null;
  /** Lens's share in hundredths of a percent. */
  basisPoints: number;
  /** Trillionths of a minor unit. */
  net: bigint;
}

export interface Share {
  /** Null for Lens. */
  owner: string | null;
  releaseId: string;
  trackId: string | null;
  amount: bigint;
}

/**
 * Shares out sales of one currency in whole minor units. The shares add up to
 * exactly what the partner reported, rounded once. Holders are rounded first
 * and their songs after, so nobody loses a unit for having many small songs.
 */
export function shareOut(sales: Sale[]): Share[] {
  const holders = new Map<string | null, Map<string, { releaseId: string; trackId: string | null; exact: bigint }>>();
  const add = (owner: string | null, { releaseId, trackId }: Sale, exact: bigint) => {
    const songs = holders.get(owner) ?? new Map();
    holders.set(owner, songs);
    const key = `${releaseId} ${trackId}`;
    const song = songs.get(key) ?? { releaseId, trackId, exact: 0n };
    song.exact += exact;
    songs.set(key, song);
  };
  for (const sale of sales) {
    const commission = (sale.net * BigInt(sale.basisPoints)) / FULL;
    add(null, sale, commission);
    let left = sale.net - commission;
    const rest = left;
    sale.parts.forEach(({ owner, basisPoints }, index) => {
      // The last one takes what is left, so the parts add up exactly.
      const part = index === sale.parts.length - 1 ? left : (rest * BigInt(basisPoints)) / FULL;
      left -= part;
      add(owner, sale, part);
    });
  }

  const parts = [...holders].map(([owner, songs]) => ({ owner, songs: [...songs.values()] }));
  const totals = allocate(parts.map(({ songs }) => songs.reduce((sum, { exact }) => sum + exact, 0n)));
  return parts.flatMap(({ owner, songs }, index) => {
    const amounts = allocate(songs.map(({ exact }) => exact), totals[index]);
    return songs.map(({ releaseId, trackId }, at) => ({ owner, releaseId, trackId, amount: amounts[at] }));
  });
}
