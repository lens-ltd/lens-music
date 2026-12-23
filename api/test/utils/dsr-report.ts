import { DSR_COLUMNS, DSR_PROFILE } from '../../src/modules/reports/dsr-flat-file.parser';

type Values = Record<string, string | number>;

const record = (type: string, columns: readonly string[], values: Values): string => {
  for (const name of Object.keys(values)) {
    if (!columns.includes(name)) throw new Error(`${type} has no ${name}`);
  }
  return [type, ...columns.map((name) => String(values[name] ?? ''))].join('\t');
};

/** A made-up report in the published layout. */
export const dsrReport = ({
  head = {},
  summaries = [{}],
  lines = [],
  foot,
  after = [],
}: {
  head?: Values;
  summaries?: Values[];
  lines?: Values[];
  foot?: [number, number] | null;
  after?: string[];
}): string => {
  const rows = [
    record('HEAD', DSR_COLUMNS.HEAD, {
      MessageVersion: 'dsrf/30', Profile: DSR_PROFILE, ProfileVersion: '1.0', MessageId: 'M-1',
      MessageCreatedDateTime: '2026-12-05T10:00:00Z', FileNumber: 1, NumberOfFiles: 1,
      UsageStartDate: '2026-11-01', UsageEndDate: '2026-11-30', SenderName: 'North Stores', ...head,
    }),
    '#SY10\tcomments are skipped',
    ...summaries.map((values, index) =>
      record('SY10', DSR_COLUMNS.SY10, {
        SummaryRecordId: `S${index + 1}`, DistributionChannelName: 'North', CommercialModel: 'SubscriptionModel',
        UseType: 'OnDemandStream', Territory: 'RW', CurrencyOfTransaction: 'RWF', CurrencyOfAccounting: 'USD',
        AllocatedNetRevenueInCurrencyOfAccounting: 0, ...values,
      }),
    ),
    ...lines.map((values, index) =>
      record('SR08', DSR_COLUMNS.SR08, {
        SalesTransactionId: `T${index + 1}`, SummaryRecordId: 'S1', SalesTransactionDate: '2026-11-15', NetUsage: 1,
        AllocatedRevenueInCurrencyOfAccounting: 0, AllocatedNetRevenueInCurrencyOfAccounting: 0, ...values,
      }),
    ),
  ];
  if (foot !== null) rows.push(`FOOT\t${foot?.[0] ?? rows.length + 1}\t${foot?.[1] ?? summaries.length}`);
  return [...rows, ...after].join('\n') + '\n';
};
