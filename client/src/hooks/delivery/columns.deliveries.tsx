import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import CoverThumb from '@/components/layout/CoverThumb';
import { useI18n } from '@/i18n/i18n';
import { DeliveryListItem } from '@/types/models/delivery.types';
import { formatAge } from './delivery.helpers';

export const useDeliveryColumns = () => {
  const { t } = useI18n();
  const deliveryColumns = useMemo<ColumnDef<DeliveryListItem>[]>(
    () => [
      {
        header: t('table.release'),
        accessorKey: 'release',
        cell: ({ row }) => (
          <span className="flex min-w-40 items-center gap-3">
            <CoverThumb url={row.original.release?.coverArtUrl} />
            <Link
              to={`/delivery/${row.original.id}`}
              className="truncate text-(--ink) underline-offset-4 hover:underline"
            >
              {row.original.release?.title || t('delivery.unknownRelease')}
            </Link>
          </span>
        ),
      },
      {
        header: t('delivery.partner'),
        accessorKey: 'partner',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.partner?.name ?? '—'}
            {row.original.partner?.isSandbox && (
              <span className="text-(--muted)"> · {t('delivery.sandbox')}</span>
            )}
          </span>
        ),
      },
      {
        header: t('table.type'),
        accessorKey: 'type',
        cell: ({ row }) => t(`delivery.type.${row.original.type.toLowerCase()}`),
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: t('delivery.stores'),
        accessorKey: 'storeIds',
        cell: ({ row }) => row.original.storeIds?.length ?? 0,
      },
      {
        header: t('delivery.age'),
        accessorKey: 'createdAt',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatAge(row.original.createdAt, t)}</span>
        ),
      },
    ],
    [t],
  );
  return { deliveryColumns };
};
