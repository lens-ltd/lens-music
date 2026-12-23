import { Readable } from 'stream';
import { gzipSync } from 'zlib';
import { dsrReport } from '../../../test/utils/dsr-report';
import { parseDsrFlatFile, ReportFormatError, ReportHeader, ReportLine, splitCells } from './dsr-flat-file.parser';

const read = async (content: string | Buffer, isPacked = false, chunk = 7) => {
  const bytes = Buffer.from(content);
  const chunks: Buffer[] = [];
  // Cut in small pieces, in the middle of cells and of letters.
  for (let at = 0; at < bytes.length; at += chunk) chunks.push(bytes.subarray(at, at + chunk));
  const lines: ReportLine[] = [];
  let header: ReportHeader | undefined;
  const issues = await parseDsrFlatFile(
    Readable.from(chunks),
    { isPacked },
    async (value) => void (header = value),
    async (line) => void lines.push(line),
  );
  return { header, lines, issues };
};
const problems = (content: string | Buffer, isPacked = false) =>
  read(content, isPacked).then(
    () => [],
    (error: ReportFormatError) => error.issues.map(({ row, message }) => `${row ?? '-'}: ${message}`),
  );

describe('DSR flat file', () => {
  const song = {
    ResourceISRC: 'rw-abc-26-00001', ReleaseICPN: '0731234567898', ResourceTitle: 'Urukundo é',
    ResourceDisplayArtistName: 'Some Artist', NetUsage: 1200, AllocatedRevenueInCurrencyOfAccounting: '1.735',
    AllocatedNetRevenueInCurrencyOfAccounting: '0.00347',
  };

  it('reads the header and the lines, with exact amounts in minor units', async () => {
    const report = dsrReport({ summaries: [{ AllocatedNetRevenueInCurrencyOfAccounting: '0.00347' }], lines: [song] });
    const { header, lines, issues } = await read(report);
    expect(header).toEqual({
      messageId: 'M-1', fileNumber: 1, numberOfFiles: 1, periodStart: '2026-11-01', periodEnd: '2026-11-30', sender: 'North Stores',
    });
    expect(lines).toEqual([
      {
        rowNumber: 4, isrc: 'RWABC2600001', upc: '0731234567898', title: 'Urukundo é', artist: 'Some Artist',
        store: 'North', territory: 'RW', saleDate: '2026-11-15', useType: 'OnDemandStream',
        commercialModel: 'SubscriptionModel', units: '1200', currency: 'USD', grossMinor: '173.5', netMinor: '0.347',
      },
    ]);
    expect(issues).toEqual([]);
    expect((await read(gzipSync(report), true)).lines).toEqual(lines);
    expect((await read('\uFEFF' + report.replace(/\n/g, '\r\n'))).lines).toEqual(lines);
  });

  it('keeps a delimiter that belongs to the text', () => {
    expect(splitCells('AS01\tA\\|B\ta\\\tb\tc\\\\d')).toEqual(['AS01', 'A|B', 'a\tb', 'c\\d']);
  });

  it('takes refunds and reports each currency in its own unit', async () => {
    const { lines } = await read(
      dsrReport({
        summaries: [{ CurrencyOfAccounting: 'RWF', AllocatedNetRevenueInCurrencyOfAccounting: '-150.5' }],
        lines: [{ ...song, NetUsage: -2, AllocatedNetRevenueInCurrencyOfAccounting: '-150.5' }],
      }),
    );
    expect(lines[0]).toMatchObject({ units: '-2', netMinor: '-150.5', currency: 'RWF' });
  });

  it('refuses a file that is cut short, changed or not a report', async () => {
    expect(await problems('')).toEqual(['-: The file is empty']);
    expect(await problems('ISRC,Title\n')).toEqual(['1: The file does not start with a report header']);
    expect(await problems(dsrReport({ foot: null }))).toEqual([
      '-: The end of the report is missing: the file is incomplete',
    ]);
    expect(await problems(dsrReport({ foot: [90, 1] }))).toEqual(['-: The report says it has 90 lines, but 4 arrived']);
    expect(await problems(dsrReport({ after: ['SR08\tmore'] }))).toEqual(['5: There are lines after the end of the report']);
    expect(await problems(dsrReport({ head: { Profile: 'UgcProfile' } }))).toEqual([
      '1: Reports of the kind "UgcProfile" cannot be imported yet',
    ]);
    expect(await problems(Buffer.from(dsrReport({ lines: [song] }), 'latin1'))).toEqual(['4: The file is not UTF-8 text']);
    expect(await problems(gzipSync(dsrReport({})).subarray(0, 60), true)).toEqual(['-: The file could not be unpacked']);
  });

  it('names every bad line and uses none', async () => {
    const report = dsrReport({
      lines: [
        song,
        { ...song, AllocatedNetRevenueInCurrencyOfAccounting: '1,20' },
        { ...song, SalesTransactionId: 'T1' },
        { ...song, SummaryRecordId: 'S9' },
        { ...song, SalesTransactionDate: '2026-02-30' },
      ],
    });
    expect(await problems(report)).toEqual([
      '5: AllocatedNetRevenue is not an amount',
      '6: The line has no id of its own, so it may be counted twice',
      '7: The line belongs to no summary',
      '8: The line has no date',
    ]);
  });

  it('says when the lines do not add up to the stated total', async () => {
    const { issues } = await read(
      dsrReport({
        head: { NumberOfFiles: 2 },
        summaries: [{ AllocatedNetRevenueInCurrencyOfAccounting: '10' }],
        lines: [{ ...song, AllocatedNetRevenueInCurrencyOfAccounting: '9.5' }],
      }),
    );
    expect(issues.map(({ message }) => message)).toEqual([
      'Summary S1 says 10 USD, its lines add up to 9.5',
      'This is file 1 of 2',
    ]);
  });

  it('stops at a line without an end', async () => {
    const endless = dsrReport({ foot: null }) + 'SR08\t' + 'x'.repeat(600_000);
    await expect(read(endless, false, 65_536)).rejects.toThrow('far too long');
  });
});
