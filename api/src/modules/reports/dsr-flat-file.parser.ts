import { Transform, TransformCallback } from 'stream';
import { StringDecoder } from 'string_decoder';
import { Readable } from 'stream';
import { createGunzip } from 'zlib';
import { formatDecimal, isCurrency, parseDecimal, toMinor } from '../../helpers/money';
import type { ReportIssue } from '../../entities/report-file.entity';

/**
 * DDEX sales reports (DSR) as flat files: one record per line, cells split by
 * tabs, `\` before a delimiter that is part of the text, `#` for a comment.
 *
 * This reads the profile made for reports to record companies, in which every
 * line carries what is owed. The order of the cells is taken from the schema
 * DDEX publishes: github.com/ddexnet/dsrf,
 * schemas/FinancialReportingToRecordCompaniesProfileSRB/1.0.
 *
 * UNCONFIRMED (RPT-2): tested with made-up files only. Compare the first real
 * file from a partner with its own totals before any money is paid from it.
 */
export const DSR_PROFILE = 'FinancialReportingToRecordCompaniesProfileSRB';

const HEAD = [
  'MessageVersion', 'Profile', 'ProfileVersion', 'MessageId', 'MessageCreatedDateTime', 'FileNumber',
  'NumberOfFiles', 'UsageStartDate', 'UsageEndDate', 'SenderPartyId', 'SenderName',
] as const;

const SY10 = [
  'SummaryRecordId', 'DistributionChannelName', 'DistributionChannelDPID', 'CommercialModel', 'UseType',
  'ReportingPeriodStartDate', 'ReportingPeriodEndDate', 'SubscriberType', 'Subscribers', 'ActiveSubscribers',
  'PromotionalActivity', 'Territory', 'ServiceDescription', 'OfferType', 'Quality', 'Usages', 'AllocatedUsages',
  'Returns', 'MusicUsageRatio', 'CurrencyOfTransaction', 'CurrencyOfAccounting', 'ExchangeRate',
  'ExchangeRateSource', 'DateOfCurrencyExchange', 'GrossRevenueInCurrencyOfTransaction',
  'GrossRevenueInCurrencyOfAccounting', 'CalculationType', 'CalculationValue', 'DeductionType',
  'DeductionsInCurrencyOfTransaction', 'DeductionsInCurrencyOfAccounting', 'NetRevenueInCurrencyOfTransaction',
  'NetRevenueInCurrencyOfAccounting', 'AllocatedRevenueInCurrencyOfTransaction',
  'AllocatedRevenueInCurrencyOfAccounting', 'AllocatedNetRevenueInCurrencyOfTransaction',
  'AllocatedNetRevenueInCurrencyOfAccounting',
] as const;

const SR08 = [
  'SalesTransactionId', 'ReleaseGRid', 'ReleaseICPN', 'DspReleaseId', 'LabelReleaseId', 'ProprietaryReleaseId',
  'ReleaseContextReleaseGRid', 'ReleaseType', 'ReleaseTitle', 'ReleaseSubTitle', 'ReleaseDisplayArtistName',
  'ReleaseDisplayArtistPartyId', 'ResourceISRC', 'ResourceISAN', 'DspResourceId', 'LabelResourceId',
  'ProprietaryResourceId', 'ResourceContextReleaseGRid', 'ResourceType', 'ResourceTitle', 'ResourceSubTitle',
  'ResourceDisplayArtistName', 'ResourceDisplayArtistPartyId', 'SummaryRecordId', 'SalesTransactionDate',
  'TotalUsages', 'Returns', 'NetUsage', 'WholesalePriceInCurrencyOfTransaction',
  'WholesalePriceInCurrencyOfAccounting', 'SuggestedConsumerPriceInCurrencyOfTransaction',
  'SuggestedConsumerPriceInCurrencyOfAccounting', 'PriceType', 'PriceRangeType',
  'PriceConsumerPaidExcSalesTaxInCurrencyOfTransaction', 'PriceConsumerPaidExcSalesTaxInCurrencyOfAccounting',
  'DeductionType', 'DeductionsInCurrencyOfTransaction', 'DeductionsInCurrencyOfAccounting', 'RightSharePercentage',
  'CalculatedUnitPriceInCurrencyOfTransaction', 'CalculatedUnitPriceInCurrencyOfAccounting',
  'AllocatedRevenueInCurrencyOfTransaction', 'AllocatedRevenueInCurrencyOfAccounting',
  'AllocatedNetRevenueInCurrencyOfTransaction', 'AllocatedNetRevenueInCurrencyOfAccounting',
  'CopyrightObligationWithDSP',
] as const;

export const DSR_COLUMNS = { HEAD, SY10, SR08 };

const MAX_LINE = 256 * 1024;
const MAX_UNPACKED_BYTES = 1024 * 1024 * 1024;
const MAX_ISSUES = 50;
const TRILLIONTHS_OF_ONE = 10n ** 12n;

export interface ReportHeader {
  messageId: string;
  fileNumber: number;
  numberOfFiles: number;
  periodStart: string;
  periodEnd: string;
  sender: string;
}

export interface ReportLine {
  rowNumber: number;
  isrc: string | null;
  upc: string | null;
  title: string | null;
  artist: string | null;
  store: string;
  territory: string;
  saleDate: string;
  useType: string;
  commercialModel: string;
  units: string;
  currency: string;
  grossMinor: string;
  netMinor: string;
}

/** The file is not used at all. The issues say why, line by line where possible. */
export class ReportFormatError extends Error {
  constructor(readonly issues: ReportIssue[]) {
    super(issues[0]?.message ?? 'The report could not be read');
    this.name = 'ReportFormatError';
  }
}

const stop = (message: string, row?: number): never => {
  throw new ReportFormatError([{ row, message }]);
};

/** Stops a small file that unpacks into an enormous one. */
class SizeLimit extends Transform {
  private size = 0;
  _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.size += chunk.length;
    if (this.size > MAX_UNPACKED_BYTES) {
      done(new ReportFormatError([{ message: 'The report is larger than 1 GB when unpacked' }]));
    } else done(null, chunk);
  }
}

async function* linesOf(source: Readable, isPacked: boolean): AsyncGenerator<string> {
  const limit = new SizeLimit();
  const unpacked = isPacked ? createGunzip() : null;
  source.on('error', (error) => limit.destroy(error));
  if (unpacked) {
    unpacked.on('error', () =>
      limit.destroy(new ReportFormatError([{ message: 'The file could not be unpacked' }])),
    );
    source.pipe(unpacked).pipe(limit);
  } else source.pipe(limit);

  const decoder = new StringDecoder('utf8');
  let rest = '';
  try {
    for await (const chunk of limit) {
      const parts = (rest + decoder.write(chunk as Buffer)).split('\n');
      rest = parts.pop() as string;
      if (rest.length > MAX_LINE) stop('The file has a line that is far too long');
      yield* parts;
    }
    rest += decoder.end();
    if (rest) yield rest;
  } finally {
    source.destroy();
    unpacked?.destroy();
  }
}

/** Cells of a line. A tab after a backslash belongs to the text. */
export const splitCells = (line: string): string[] =>
  line.split(/(?<!\\)\t/).map((cell) => cell.replace(/\\([\\|\t])/g, '$1').trim());

type Cells<T extends readonly string[]> = Record<T[number], string>;
const named = <T extends readonly string[]>(columns: T, cells: string[]): Cells<T> =>
  Object.fromEntries(columns.map((name, index) => [name, cells[index + 1] ?? ''])) as Cells<T>;

const isDate = (text: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) &&
  new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);

interface Summary {
  store: string;
  territory: string;
  useType: string;
  commercialModel: string;
  currency: string;
  stated: bigint;
  added: bigint;
}

/**
 * Reads a report line by line and hands over its lines. Any line that makes no
 * sense fails the whole file, since half a report is wrong money. Returns what
 * to check although the file is good.
 */
export async function parseDsrFlatFile(
  source: Readable,
  { isPacked = false }: { isPacked?: boolean },
  onHeader: (header: ReportHeader) => Promise<void>,
  onLine: (line: ReportLine) => Promise<void>,
): Promise<ReportIssue[]> {
  const issues: ReportIssue[] = [];
  const summaries = new Map<string, Summary>();
  const transactions = new Set<string>();
  let header: ReportHeader | undefined;
  let foot: string[] | undefined;
  let row = 0;
  let comments = 0;

  const wrong = (message: string) => {
    issues.push({ row, message });
    if (issues.length >= MAX_ISSUES) throw new ReportFormatError(issues);
  };
  const amount = (name: string, text: string): bigint => {
    const value = parseDecimal(text);
    if (value === null) wrong(`${name} is not an amount`);
    return value ?? 0n;
  };

  for await (const raw of linesOf(source, isPacked)) {
    row += 1;
    const line = row === 1 ? raw.replace(/^\uFEFF/, '') : raw;
    const text = line.replace(/\r$/, '');
    if (!text.trim()) {
      comments += 1;
      continue;
    }
    if (text.startsWith('#')) {
      comments += 1;
      continue;
    }
    if (/[\u0000\uFFFD]/.test(text)) stop('The file is not UTF-8 text', row);
    if (foot) stop('There are lines after the end of the report', row);
    const cells = splitCells(text);
    const type = cells[0].replace(/\.\d+$/, '');

    if (!header) {
      if (type !== 'HEAD' && type !== 'SRHE') stop('The file does not start with a report header', row);
      const head = named(HEAD, cells);
      if (head.Profile !== DSR_PROFILE) {
        stop(`Reports of the kind "${head.Profile.slice(0, 80)}" cannot be imported yet`, row);
      }
      if (!head.MessageId || head.MessageId.length > 255) stop('The header has no message id', row);
      if (!isDate(head.UsageStartDate) || !isDate(head.UsageEndDate)) stop('The header has no period', row);
      header = {
        messageId: head.MessageId,
        fileNumber: Number(head.FileNumber) || 1,
        numberOfFiles: Number(head.NumberOfFiles) || 1,
        periodStart: head.UsageStartDate,
        periodEnd: head.UsageEndDate,
        sender: head.SenderName,
      };
      await onHeader(header);
      continue;
    }

    if (type === 'SY10') {
      const cell = named(SY10, cells);
      if (!isCurrency(cell.CurrencyOfAccounting)) {
        wrong(`"${cell.CurrencyOfAccounting.slice(0, 10)}" is not a currency`);
        continue;
      }
      if (!cell.SummaryRecordId || summaries.has(cell.SummaryRecordId)) wrong('The summary has no id of its own');
      summaries.set(cell.SummaryRecordId, {
        store: (cell.DistributionChannelName || cell.ServiceDescription || header.sender).slice(0, 255),
        territory: cell.Territory.slice(0, 20),
        useType: cell.UseType.slice(0, 60),
        commercialModel: cell.CommercialModel.slice(0, 60),
        currency: cell.CurrencyOfAccounting,
        stated: amount('AllocatedNetRevenue', cell.AllocatedNetRevenueInCurrencyOfAccounting),
        added: 0n,
      });
    } else if (type === 'SR08') {
      const cell = named(SR08, cells);
      const summary = summaries.get(cell.SummaryRecordId);
      if (!summary) {
        wrong('The line belongs to no summary');
        continue;
      }
      if (!cell.SalesTransactionId || transactions.has(cell.SalesTransactionId)) {
        wrong('The line has no id of its own, so it may be counted twice');
      }
      transactions.add(cell.SalesTransactionId);
      if (!isDate(cell.SalesTransactionDate)) wrong('The line has no date');
      const units = amount('NetUsage', cell.NetUsage);
      const gross = amount('AllocatedRevenue', cell.AllocatedRevenueInCurrencyOfAccounting);
      const net = amount('AllocatedNetRevenue', cell.AllocatedNetRevenueInCurrencyOfAccounting);
      summary.added += net;
      const isrc = cell.ResourceISRC.replace(/[^a-z0-9]/gi, '').toUpperCase();
      const upc = cell.ReleaseICPN.replace(/\D/g, '');
      // After the first problem the file is only checked, not used.
      if (issues.length) continue;
      await onLine({
        rowNumber: row,
        isrc: isrc.length === 12 ? isrc : null,
        upc: upc.length >= 8 && upc.length <= 14 ? upc : null,
        title: (cell.ResourceTitle || cell.ReleaseTitle).slice(0, 500) || null,
        artist: (cell.ResourceDisplayArtistName || cell.ReleaseDisplayArtistName).slice(0, 500) || null,
        store: summary.store,
        territory: summary.territory,
        saleDate: cell.SalesTransactionDate,
        useType: summary.useType,
        commercialModel: summary.commercialModel,
        units: formatDecimal(units),
        currency: summary.currency,
        grossMinor: formatDecimal(toMinor(gross, summary.currency)),
        netMinor: formatDecimal(toMinor(net, summary.currency)),
      });
    } else if (type === 'FOOT' || type === 'SRFO') {
      foot = cells;
    } else if (type !== 'DE01') {
      wrong(`Lens does not know records of the kind "${type.slice(0, 20)}"`);
    }
  }

  if (!header) stop('The file is empty');
  if (!foot) stop('The end of the report is missing: the file is incomplete');
  // Senders differ in whether comments count.
  const stated = Number(foot![1]);
  if (stated !== row && stated !== row - comments) {
    issues.push({ message: `The report says it has ${foot![1]} lines, but ${row} arrived` });
  }
  if (Number(foot![2]) !== summaries.size) {
    issues.push({ message: `The report says it has ${foot![2]} summaries, but ${summaries.size} arrived` });
  }
  if (issues.length) throw new ReportFormatError(issues);

  const checks: ReportIssue[] = [];
  for (const [id, { stated: total, added, currency }] of summaries) {
    const difference = toMinor(total - added, currency);
    if (difference > TRILLIONTHS_OF_ONE || difference < -TRILLIONTHS_OF_ONE) {
      checks.push({
        message: `Summary ${id.slice(0, 50)} says ${formatDecimal(total)} ${currency}, its lines add up to ${formatDecimal(added)}`,
      });
    }
  }
  if (header!.numberOfFiles > 1) {
    checks.push({ message: `This is file ${header!.fileNumber} of ${header!.numberOfFiles}` });
  }
  return checks.slice(0, MAX_ISSUES);
}
