import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import { useI18n } from '@/i18n/i18n';
import { DeliveryPartner, StoreRouteLine } from '@/types/models/delivery.types';
import { formatDate } from '@/utils/strings.helper';

type Translate = (key: string, variables?: Record<string, string | number>) => string;

/** How releases reach a store today, in words. */
export const connectionLabel = (route: StoreRouteLine['route'], t: Translate): string => {
  if (!route) return t('stores.notConnected');
  if (route.partnerKind === 'MANUAL') return t('stores.connection.manual');
  return route.isSandbox ? t('stores.connection.test') : t('stores.connected');
};

export const useStoreColumns = () => {
  const { t } = useI18n();
  const storeColumns = useMemo<ColumnDef<StoreRouteLine>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: 'name',
        cell: ({ row }) => (
          <Link
            to={`/stores/${row.original.storeId}`}
            className="text-(--ink) underline-offset-4 hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        header: t('stores.route'),
        accessorKey: 'route',
        cell: ({ row }) =>
          row.original.route?.partnerName ?? (
            <span className="text-(--muted)">{t('stores.route.none')}</span>
          ),
      },
      {
        header: t('table.connection'),
        accessorKey: 'connection',
        cell: ({ row }) => (
          <span
            className={`whitespace-nowrap ${row.original.route ? 'text-(--ink)' : 'text-(--muted)'}`}
          >
            {connectionLabel(row.original.route, t)}
          </span>
        ),
      },
      {
        header: t('table.status'),
        accessorKey: 'isActive',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
    ],
    [t],
  );
  return { storeColumns };
};

export const usePartnerColumns = (onEdit?: (partner: DeliveryPartner) => void) => {
  const { t } = useI18n();
  const partnerColumns = useMemo<ColumnDef<DeliveryPartner>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: 'name',
        cell: ({ row }) => (
          <>
            {row.original.name}
            {row.original.unreadableFiles > 0 && (
              <span className="block type-meta">
                {t('partners.unreadableFiles', { count: row.original.unreadableFiles })}
              </span>
            )}
          </>
        ),
      },
      {
        header: t('partners.kind'),
        accessorKey: 'kind',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {t(`partners.kind.${row.original.kind.toLowerCase()}`)}
            {!row.original.isDeliverable && (
              <span className="text-(--muted)"> · {t('partners.notSupported')}</span>
            )}
          </span>
        ),
      },
      {
        header: t('partners.mode'),
        accessorKey: 'isSandbox',
        cell: ({ row }) => t(row.original.isSandbox ? 'partners.mode.test' : 'partners.mode.live'),
      },
      {
        header: t('delivery.stores'),
        accessorKey: 'stores',
        cell: ({ row }) => row.original.stores.length,
      },
      {
        header: t('partners.lastDelivery'),
        accessorKey: 'lastSentAt',
        cell: ({ row }) =>
          row.original.lastSentAt ? (
            <span className="whitespace-nowrap">
              {formatDate(row.original.lastSentAt, 'D MMM YYYY')}
            </span>
          ) : (
            <span className="text-(--muted)">{t('partners.lastDelivery.none')}</span>
          ),
      },
      {
        header: t('table.status'),
        accessorKey: 'isActive',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      ...(onEdit
        ? ([
            {
              header: t('table.actions'),
              accessorKey: 'actions',
              cell: ({ row }) => (
                <button
                  type="button"
                  className="text-(--signal) underline-offset-4 hover:underline"
                  onClick={() => onEdit(row.original)}
                >
                  {t('action.edit')}
                </button>
              ),
            },
          ] as ColumnDef<DeliveryPartner>[])
        : []),
    ],
    [t, onEdit],
  );
  return { partnerColumns };
};
