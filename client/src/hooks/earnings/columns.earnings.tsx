import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { formatPeriod } from '@/hooks/reports/columns.reports';
import { useI18n } from '@/i18n/i18n';
import { EarningsEntry } from '@/types/models/earnings.types';
import { formatMinor } from '@/utils/money';
import { formatDate } from '@/utils/strings.helper';

export const useEarningsColumns = () => {
  const { t, language } = useI18n();
  const earningsColumns = useMemo<ColumnDef<EarningsEntry>[]>(
    () => [
      {
        header: t('earnings.date'),
        accessorKey: 'createdAt',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatDate(row.original.createdAt, 'D MMM YYYY')}</span>
        ),
      },
      {
        header: t('earnings.what'),
        accessorKey: 'kind',
        cell: ({ row: { original: entry } }) => (
          <span className="block min-w-40 max-w-80">
            <span className="block text-(--ink)">
              {t(`earnings.kind.${entry.kind}`)}
            </span>
            {entry.rate && (
              <span className="block type-meta">
                {t('earnings.rate', {
                  from: entry.fromCurrency ?? '',
                  rate: new Intl.NumberFormat(language, { maximumFractionDigits: 12 }).format(Number(entry.rate)),
                  to: entry.toCurrency ?? '',
                })}
              </span>
            )}
          </span>
        ),
      },
      {
        header: t('earnings.release'),
        accessorKey: 'releaseTitle',
        cell: ({ row: { original: entry } }) =>
          entry.releaseId && !entry.isOwn ? (
            <span className="block max-w-72 truncate">{entry.releaseTitle || t('earnings.untitled')}</span>
          ) : entry.releaseId ? (
            <Link
              to={`/releases/${entry.releaseId}`}
              className="block max-w-72 truncate text-(--ink) underline-offset-4 hover:underline"
            >
              {entry.releaseTitle || t('earnings.untitled')}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        header: t('earnings.soldIn'),
        accessorKey: 'periodStart',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatPeriod(row.original)}</span>,
      },
      {
        header: t('earnings.amount'),
        accessorKey: 'amountMinor',
        cell: ({ row: { original: entry } }) => (
          <span className="whitespace-nowrap tabular-nums text-(--ink)">
            {formatMinor(entry.amountMinor, entry.currency, language)}
          </span>
        ),
      },
    ],
    [t, language],
  );
  return { earningsColumns };
};
