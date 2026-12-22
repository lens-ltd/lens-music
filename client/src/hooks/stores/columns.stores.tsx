import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";
import { Store } from "@/types/models/store.types";
import { formatDate } from "@/utils/strings.helper";
import { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { LuEllipsis, LuInfo } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';
import StatusBadge from '@/components/feedbacks/StatusBadge';

export const useStoreColumns = () => {
  const { t } = useI18n();
  const storeColumns = useMemo<ColumnDef<Store>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: "name",
        cell: ({ row }) => row.original.name || "—",
      },
      {
        header: t('table.slug'),
        accessorKey: "slug",
        cell: ({ row }) => (
          <span className="text-xs text-(--muted)">
            {row.original.slug || "—"}
          </span>
        ),
      },
      {
        header: t('table.connection'),
        accessorKey: "ddexPartyId",
        // A store is reachable once it has a real delivery identity (FIX-4).
        cell: ({ row }) => (
          <span className={row.original?.ddexPartyId?.trim() ? "text-(--ink)" : "text-(--muted)"}>
            {row.original?.ddexPartyId?.trim()
              ? t('stores.connected')
              : t('stores.notConnected')}
          </span>
        ),
      },
      {
        header: t('table.status'),
        accessorKey: "isActive",
        cell: ({ row }) => {
          const status = row.original.isActive ? "ACTIVE" : "INACTIVE";
          return (
            <StatusBadge status={status} />
          );
        },
      },
      {
        header: t('table.sort'),
        accessorKey: "sortOrder",
        cell: ({ row }) => row.original.sortOrder ?? "—",
      },
      {
        header: t('table.lastUpdated'),
        accessorKey: "updatedAt",
        cell: ({ row }) =>
          row.original.updatedAt
            ? formatDate(row.original.updatedAt, "DD/MM/YYYY HH:mm")
            : "—",
      },
      {
        header: t('table.actions'),
        accessorKey: "actions",
        cell: ({ row }) => (
          <CustomPopover
            trigger={
              <button type="button" className={ellipsisHClassName} aria-label={t('action.more')}><LuEllipsis className="size-4" aria-hidden="true" /></button>
            }
          >
            <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
              <TableActionButton
                icon={LuInfo}
                to={`/stores/${row.original.id}`}
              >
                {t('action.viewDetails')}
              </TableActionButton>
            </menu>
          </CustomPopover>
        ),
      },
    ],
    [t],
  );

  return { storeColumns };
};
