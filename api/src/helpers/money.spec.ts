import { allocate, convertMinor, currencyDigits, formatDecimal, isCurrency, parseDecimal, roundToWhole, toMinor } from './money';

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

  it('rounds a list without making or losing a unit', () => {
    const parts = (...texts: string[]) => texts.map((text) => parseDecimal(text)!);
    expect(allocate(parts('0.5', '0.3', '0.2')).map(String)).toEqual(['1', '0', '0']);
    expect(allocate(parts('-1.5', '0.25')).map(String)).toEqual(['-1', '0']);
    expect(allocate(parts('1.2', '1.8'), 3n).map(String)).toEqual(['1', '2']);
    expect(allocate([])).toEqual([]);
    expect(() => allocate(parts('1.2'), 5n)).toThrow('not a rounding');
  });

  it('converts between currencies with different decimals', () => {
    const rate = (text: string) => parseDecimal(text)!;
    // 435.54 dollars at 1,452.35 francs.
    expect(convertMinor(43554n, 'USD', 'RWF', rate('1452.35'))).toBe(632_557n);
    expect(convertMinor(1000n, 'RWF', 'USD', rate('0.000688'))).toBe(69n);
    expect([1n, -1n].map((amount) => convertMinor(amount, 'USD', 'EUR', rate('0.5')))).toEqual([1n, -1n]);
  });

  it('rounds a half away from zero', () => {
    expect(['0.5', '-0.5', '1.49', '-2.51'].map((text) => String(roundToWhole(parseDecimal(text)!)))).toEqual([
      '1', '-1', '1', '-3',
    ]);
  });
});
