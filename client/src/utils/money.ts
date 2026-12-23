/**
 * An amount in whole minor units, as the API sends it, for reading. The text
 * is never turned into a floating-point number, so no cent is lost on the way.
 */
export const formatMinor = (minor: string, currency: string, locale?: string): string => {
  const format = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const sign = minor.startsWith('-') ? '-' : '';
  const text = minor.replace('-', '').padStart(digits + 1, '0');
  const whole = text.slice(0, text.length - digits);
  const amount = `${sign}${whole}${digits ? `.${text.slice(-digits)}` : ''}`;
  // `format` takes an exact decimal as text; the types here are older than that.
  return format.format(amount as unknown as number);
};

const digitsOf = (currency: string): number =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** What someone typed, such as `1250.5`, as whole minor units. Null when it is not an amount of that currency. */
export const parseAmount = (text: string, currency: string): string | null => {
  const digits = digitsOf(currency);
  const match = /^(\d{1,12})(?:[.,](\d{1,3}))?$/.exec(text.trim());
  if (!match || (match[2] ?? '').length > digits) return null;
  const minor = `${match[1]}${(match[2] ?? '').padEnd(digits, '0')}`.replace(/^0+/, '');
  return minor || null;
};

/** The other way round, for a field someone can edit. */
export const toAmountText = (minor: string, currency: string): string => {
  const digits = digitsOf(currency);
  if (!digits) return minor;
  const text = minor.padStart(digits + 1, '0');
  return `${text.slice(0, -digits)}.${text.slice(-digits)}`;
};
