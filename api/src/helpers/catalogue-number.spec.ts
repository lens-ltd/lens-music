import { CATALOG_PATTERN, formatCatalogNumber, isLensCatalogNumber } from './catalogue-number';
import { generateCatalogNumber } from './releases.helper';

describe('catalogue numbers', () => {
  it('takes one run of # and the characters catalogues use', () => {
    for (const pattern of ['KGL-YYYY-###', 'KGL####', '## KGL', 'A.B/##']) expect(pattern).toMatch(CATALOG_PATTERN);
    for (const pattern of ['', 'KGL', 'KGL-#', 'KGL-##-##', 'kgl-##', 'KGL_##', 'KGL-#######']) {
      expect(pattern).not.toMatch(CATALOG_PATTERN);
    }
  });

  it('fills in the year and the number', () => {
    expect(formatCatalogNumber('KGL-YYYY-###', 2026, 7)).toBe('KGL-2026-007');
    expect(formatCatalogNumber('KGL##', 2026, 1234)).toBe('KGL1234');
  });

  it('knows a number that Lens made up', () => {
    expect(isLensCatalogNumber(generateCatalogNumber())).toBe(true);
    expect(isLensCatalogNumber(undefined)).toBe(true);
    expect(isLensCatalogNumber('KGL-2026-007')).toBe(false);
  });
});
