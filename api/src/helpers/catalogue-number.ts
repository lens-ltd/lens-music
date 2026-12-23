/** Capital letters, digits and `. / -` or a space, with one run of # for the number. YYYY stands for the year. */
export const CATALOG_PATTERN = /^[A-Z0-9./ -]*#{2,6}[A-Z0-9./ -]*$/;
export const MAX_CATALOG_PATTERN = 30;

/** `KGL-YYYY-###` with 2026 and 7 gives `KGL-2026-007`. A number that outgrows its places keeps all its digits. */
export const formatCatalogNumber = (pattern: string, year: number, number: number): string =>
  pattern
    .replace(/#+/, (places) => String(number).padStart(places.length, '0'))
    .replace('YYYY', String(year));

/** Whether Lens made the number up when the release was started. */
export const isLensCatalogNumber = (value?: string | null): boolean => !value || /^LNS\d{4,10}$/.test(value);
