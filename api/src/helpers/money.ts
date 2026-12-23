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

/** To the nearest whole; a half goes away from zero. */
export function roundToWhole(value: bigint): bigint {
  const size = value < 0n ? -value : value;
  const rounded = (size + ONE / 2n) / ONE;
  return value < 0n ? -rounded : rounded;
}
