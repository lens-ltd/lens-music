import { describe, expect, it } from 'vitest';
import { formatMinor } from './money';

describe('formatMinor', () => {
  const plain = (...args: Parameters<typeof formatMinor>) => formatMinor(...args).replace(/\s/g, ' ');

  it('puts the decimals where the currency has them', () => {
    expect(plain('313', 'USD', 'en')).toBe('$3.13');
    expect(plain('5', 'USD', 'en')).toBe('$0.05');
    expect(plain('-1250', 'USD', 'en')).toBe('-$12.50');
    expect(plain('1250', 'RWF', 'en')).toBe('RWF 1,250');
    expect(plain('0', 'USD', 'fr')).toBe('0,00 $US');
  });

  it('keeps every digit of a very large amount', () => {
    expect(plain('900719925474099312345', 'USD', 'en')).toBe('$9,007,199,254,740,993,123.45');
  });
});
