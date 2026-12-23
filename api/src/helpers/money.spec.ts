import { currencyDigits, formatDecimal, isCurrency, parseDecimal, roundToWhole, toMinor } from './money';

describe('exact money', () => {
  const minor = (text: string, currency: string) => formatDecimal(toMinor(parseDecimal(text)!, currency));

  it('keeps every digit', () => {
    for (const text of ['0', '0.1', '-0.3', '409.05', '0.000000000001', '999999999999999999.999999999999']) {
      expect(formatDecimal(parseDecimal(text)!)).toBe(text);
    }
    // 0.1 + 0.2 is not 0.3 with floating-point numbers.
    expect(formatDecimal(parseDecimal('0.1')! + parseDecimal('0.2')!)).toBe('0.3');
  });

  it('refuses what is not a plain decimal', () => {
    for (const text of ['', ' 1', '1e3', '1,5', '.5', '5.', '+1', 'NaN', '=1', '0.0000000000001']) {
      expect(parseDecimal(text)).toBeNull();
    }
  });

  it('knows the smallest unit of a currency', () => {
    expect(['USD', 'EUR', 'RWF', 'KWD'].map(currencyDigits)).toEqual([2, 2, 0, 3]);
    expect([minor('0.00347', 'USD'), minor('1250.5', 'RWF')]).toEqual(['0.347', '1250.5']);
    expect([isCurrency('USD'), isCurrency('usd'), isCurrency('ZZZ')]).toEqual([true, false, false]);
  });

  it('rounds a half away from zero', () => {
    expect(['0.5', '-0.5', '1.49', '-2.51'].map((text) => String(roundToWhole(parseDecimal(text)!)))).toEqual([
      '1', '-1', '1', '-3',
    ]);
  });
});
