import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import { useI18n } from '@/i18n/i18n';
import { ReportListItem, UnmatchedLine } from '@/types/models/report.types';
import { formatMinor } from '@/utils/money';
import { formatDate, formatNumbers } from '@/utils/strings.helper';

export const formatPeriod = (report: Pick<ReportListItem, 'periodStart' | 'periodEnd'>): string =>
  report.periodStart && report.periodEnd
    ? `${formatDate(report.periodStart, 'D MMM YYYY')} – ${formatDate(report.periodEnd, 'D MMM YYYY')}`
    : '—';

export const useReportColumns = () => {
  const { t, language } = useI18n();
  const reportColumns = useMemo<ColumnDef<ReportListItem>[]>(
    () => [
      {
        header: t('reports.file'),
        accessorKey: 'name',
        cell: ({ row }) => (
          <Link
            to={`/reports/${row.original.id}`}
            className="block max-w-72 truncate text-(--ink) underline-offset-4 hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        header: t('delivery.partner'),
        accessorKey: 'partner',
        cell: ({ row }) => row.original.partner?.name ?? '—',
      },
      {
        header: t('reports.period'),
        accessorKey: 'periodStart',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatPeriod(row.original)}</span>,
      },
      {
        header: t('reports.matched'),
        accessorKey: 'matchedCount',
        cell: ({ row }) =>
          row.original.status === 'IMPORTED' ? (
            <span className="whitespace-nowrap">
              {t('reports.matchedOf', {
                matched: formatNumbers(row.original.matchedCount, language),
                total: formatNumbers(row.original.lineCount, language),
              })}
            </span>
          ) : (
            '—'
          ),
      },
      {
        header: t('reports.uploaded'),
        accessorKey: 'createdAt',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatDate(row.original.createdAt, 'D MMM YYYY')}</span>
        ),
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    [t, language],
  );
  return { reportColumns };
};

export const useUnmatchedColumns = () => {
  const { t, language } = useI18n();
  const unmatchedColumns = useMemo<ColumnDef<UnmatchedLine>[]>(
    () => [
      {
        header: t('table.title'),
        accessorKey: 'title',
        cell: ({ row }) => (
          <span className="block min-w-40 max-w-80">
            <span className="block truncate text-(--ink)">{row.original.title ?? '—'}</span>
            {row.original.artist && (
              <span className="block truncate type-meta">{row.original.artist}</span>
            )}
          </span>
        ),
      },
      { header: 'ISRC', accessorKey: 'isrc', cell: ({ row }) => row.original.isrc ?? '—' },
      { header: 'UPC', accessorKey: 'upc', cell: ({ row }) => row.original.upc ?? '—' },
      {
        header: t('reports.units'),
        accessorKey: 'units',
        cell: ({ row }) => formatNumbers(row.original.units, language),
      },
      {
        header: t('reports.net'),
        accessorKey: 'netMinor',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatMinor(row.original.netMinor, row.original.currency, language)}
          </span>
        ),
      },
    ],
    [t, language],
  );
  return { unmatchedColumns };
};
