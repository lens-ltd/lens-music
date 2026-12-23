import { describe, expect, it } from 'vitest';
import { formatMinor, parseAmount, toAmountText } from './money';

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

  it('reads an amount without rounding it', () => {
    expect(['10', '10.5', '0,07', '007.10'].map((text) => parseAmount(text, 'USD'))).toEqual(['1000', '1050', '7', '710']);
    expect(['', '0', '0.00', '1.234', '-1', '1e3', '1 000'].map((text) => parseAmount(text, 'USD'))).toEqual(Array(7).fill(null));
    expect([parseAmount('1500', 'RWF'), parseAmount('1500.5', 'RWF')]).toEqual(['1500', null]);
    expect([toAmountText('7', 'USD'), toAmountText('43554', 'USD'), toAmountText('1500', 'RWF')]).toEqual(['0.07', '435.54', '1500']);
  });
});
