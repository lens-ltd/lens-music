import { describe, expect, it } from 'vitest';
import { formatBasisPoints, parsePercent } from './percent';

describe('percentages', () => {
  it('reads what people type', () => {
    expect(['25', '25.5', '33,33', '0.01', '100', ' 8 '].map(parsePercent)).toEqual([2500, 2550, 3333, 1, 10_000, 800]);
    expect(['', '0', '100.01', '1.234', '-5', '5%', 'x'].map(parsePercent)).toEqual(Array(7).fill(null));
  });

  it('shows them', () => {
    expect([2500, 3333, 1].map((value) => formatBasisPoints(value, 'en'))).toEqual(['25%', '33.33%', '0.01%']);
  });
});
