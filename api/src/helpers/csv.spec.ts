import { toCsv } from './csv';

describe('CSV', () => {
  it('quotes what needs it and disarms formulas', () => {
    const csv = toCsv(
      ['Title', 'Net'],
      [
        ['=HYPERLINK("http://x")', -5],
        ['+1', null],
        ['-cmd', undefined],
        ['@SUM(A1)', 0],
        ['  =1', '\t=1'],
        ['Rain, "again"\nand again', 'Rwanda'],
      ],
    );
    expect(csv).toBe(
      '\uFEFFTitle,Net\r\n"\'=HYPERLINK(""http://x"")",-5\r\n\'+1,\r\n\'-cmd,\r\n\'@SUM(A1),0\r\n' +
        '\'  =1,\'\t=1\r\n"Rain, ""again""\nand again",Rwanda\r\n',
    );
  });
});
