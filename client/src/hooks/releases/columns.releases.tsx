import { useMemo } from "react";
import { setDeleteReleaseModal, setSelectedRelease } from "@/state/features/releaseSlice";
import { useAppDispatch } from "@/state/hooks";
import { Release } from "@/types/models/release.types";
import { ColumnDef, Row } from "@tanstack/react-table";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";

import { LuEllipsis, LuInfo, LuSquarePen, LuTrash2 } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';
import StatusBadge from '@/components/feedbacks/StatusBadge';

export const useReleaseColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();

  const releaseColumns = useMemo<ColumnDef<Release>[]>(
    () => [
      {
        header: t('table.number'),
        accessorKey: 'no',
        cell: ({ row }) => row.index + 1,
      },
      {
        header: t('table.catalogNumber'),
        accessorKey: 'catalogNumber',
      },
      {
        header: t('table.title'),
        accessorKey: 'title',
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: t('table.type'),
        accessorKey: 'type',
        cell: ({ row }) => capitalizeString(row?.original?.type),
      },
      {
        header: t('table.parentalAdvisory'),
        accessorKey: 'parentalAdvisory',
        cell: ({ row }) => capitalizeString(row?.original?.parentalAdvisory),
      },
      {
        header: t('table.lastUpdated'),
        accessorKey: 'updatedAt',
        cell: ({ row }) =>
          formatDate(row?.original?.updatedAt, 'DD/MM/YYYY HH:mm'),
      },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row }: { row: Row<Release> }) => {
          return (
            <CustomPopover trigger={<button type="button" className={ellipsisHClassName} aria-label={t('action.more')}><LuEllipsis className="size-4" aria-hidden="true" /></button>}>
              <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
                <TableActionButton icon={LuInfo} to={`/releases/${row?.original?.id}`}>
                  {t('action.viewDetails')}
                </TableActionButton>
                <TableActionButton icon={LuSquarePen} to={`/releases/${row?.original?.id}/wizard`}>
                  {t('action.resume')}
                </TableActionButton>
                <TableActionButton icon={LuTrash2} iconClassName="text-(--danger)" onClick={(e) => {
                  e.preventDefault();
                  if (row?.original?.id) {
                    dispatch(setSelectedRelease(row.original));
                    dispatch(setDeleteReleaseModal(true));
                  }
                }}>
                  {t('action.delete')}
                </TableActionButton>
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [dispatch, t]
  );

  return { releaseColumns };
};
