/**
 * A table as CSV. A spreadsheet runs a cell that starts with one of these
 * signs as a formula, and names in our tables come from outside, so such a
 * cell gets an apostrophe in front.
 */
const cell = (value: string | number | null | undefined): string => {
  const text = String(value ?? '');
  const safe = typeof value !== 'number' && /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const toCsv = (
  header: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string => `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
