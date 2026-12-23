/**
 * Exact money. Amounts are text or `bigint`, never a floating-point number.
 * A minor unit is the smallest coin of a currency: a cent, or a whole franc.
 */

const PLACES = 12;
const ONE = 10n ** BigInt(PLACES);
const DECIMAL = /^(-?)(\d{1,18})(?:\.(\d{1,12}))?$/;

const currencies = new Set(Intl.supportedValuesOf('currency'));
export const isCurrency = (code: string): boolean => currencies.has(code);

/** How many decimals a currency has: 2 for USD, 0 for RWF. */
export const currencyDigits = (code: string): number =>
  new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions()
    .maximumFractionDigits ?? 2;

/** A decimal as an exact number of trillionths, or null when it is not one. */
export function parseDecimal(text: string): bigint | null {
  const match = DECIMAL.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ''] = match;
  const value = BigInt(whole) * ONE + BigInt(fraction.padEnd(PLACES, '0'));
  return sign ? -value : value;
}

/** Trillionths as a plain decimal, without needless zeros. */
export function formatDecimal(value: bigint): string {
  const size = value < 0n ? -value : value;
  const fraction = String(size % ONE).padStart(PLACES, '0').replace(/0+$/, '');
  return `${value < 0n ? '-' : ''}${size / ONE}${fraction ? `.${fraction}` : ''}`;
}

/** An amount in whole currency units as minor units, which may have a fraction. */
export const toMinor = (value: bigint, currency: string): bigint =>
  value * 10n ** BigInt(currencyDigits(currency));

/**
 * Whole minor units of one currency in another, rounded once. `rate` says how
 * many whole units of `to` one whole unit of `from` buys, in trillionths.
 */
export function convertMinor(amount: bigint, from: string, to: string, rate: bigint): bigint {
  const top = amount * rate * 10n ** BigInt(currencyDigits(to));
  const bottom = ONE * 10n ** BigInt(currencyDigits(from));
  const size = top < 0n ? -top : top;
  const rounded = (size * 2n + bottom) / (bottom * 2n);
  return top < 0n ? -rounded : rounded;
}

/** To the nearest whole; a half goes away from zero. */
export function roundToWhole(value: bigint): bigint {
  const size = value < 0n ? -value : value;
  const rounded = (size + ONE / 2n) / ONE;
  return value < 0n ? -rounded : rounded;
}

/**
 * Rounds amounts so that they add up to exactly `total`, by default their sum
 * rounded once. The units left over go to the largest fractions.
 */
export function allocate(parts: bigint[], total = roundToWhole(parts.reduce((sum, part) => sum + part, 0n))): bigint[] {
  const floors = parts.map((part) => (part - (((part % ONE) + ONE) % ONE)) / ONE);
  let left = total - floors.reduce((sum, part) => sum + part, 0n);
  if (left < 0n || left > BigInt(parts.length)) throw new Error('The total is not a rounding of the parts');
  const byFraction = parts
    .map((part, index) => ({ index, fraction: part - floors[index] * ONE }))
    .sort((a, b) => (a.fraction === b.fraction ? a.index - b.index : a.fraction > b.fraction ? -1 : 1));
  for (const { index } of byFraction) {
    if (left <= 0n) break;
    floors[index] += 1n;
    left -= 1n;
  }
  return floors;
}
