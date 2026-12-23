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
