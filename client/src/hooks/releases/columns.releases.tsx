import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { setDeleteReleaseModal, setSelectedRelease } from "@/state/features/releaseSlice";
import { useAppDispatch } from "@/state/hooks";
import { Release, isReleaseDeletable, isReleaseEditable } from "@/types/models/release.types";
import { ColumnDef, Row } from "@tanstack/react-table";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";

import { LuEllipsis, LuInfo, LuSquarePen, LuTrash2 } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import CoverThumb from '@/components/layout/CoverThumb';

export const useReleaseColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const can = useCan();

  const releaseColumns = useMemo<ColumnDef<Release>[]>(
    () => [
      {
        header: t('table.release'),
        accessorKey: 'title',
        cell: ({ row }) => (
          <span className="flex min-w-40 items-center gap-3">
            <CoverThumb url={row.original.coverArtUrl} />
            <span className="min-w-0">
              <Link
                to={`/releases/${row.original.id}`}
                className="block truncate text-(--ink) underline-offset-4 hover:underline"
              >
                {row.original.title || t('wizard.untitled')}
              </Link>
              {row.original.version && (
                <span className="block truncate type-meta">
                  {row.original.version}
                </span>
              )}
            </span>
          </span>
        ),
      },
      {
        header: t('table.mainArtist'),
        accessorKey: 'mainArtist',
        cell: ({ row }) => row.original.mainArtist || '—',
      },
      {
        header: t('table.type'),
        accessorKey: 'type',
        cell: ({ row }) => capitalizeString(row?.original?.type),
      },
      {
        header: t('table.releaseDate'),
        accessorKey: 'digitalReleaseDate',
        cell: ({ row }) =>
          row.original.digitalReleaseDate ? (
            <span className="whitespace-nowrap">
              {formatDate(row.original.digitalReleaseDate, 'D MMM YYYY')}
            </span>
          ) : (
            <span className="text-(--muted)">{t('table.notSet')}</span>
          ),
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: () => <span className="sr-only">{t('table.actions')}</span>,
        accessorKey: 'actions',
        // The menu offers only what the release's status allows (LIFE-4).
        cell: ({ row }: { row: Row<Release> }) => {
          const release = row.original;
          const editable = isReleaseEditable(release?.status);
          return (
            <CustomPopover trigger={<button type="button" className={ellipsisHClassName} aria-label={t('action.more')}><LuEllipsis className="size-4" aria-hidden="true" /></button>}>
              <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
                <TableActionButton icon={LuInfo} to={`/releases/${release?.id}`}>
                  {t(editable ? 'action.viewDetails' : 'action.view')}
                </TableActionButton>
                {editable && can(PERMISSIONS.UPDATE_RELEASE) && (
                  <TableActionButton icon={LuSquarePen} to={`/releases/${release?.id}/wizard`}>
                    {t('action.resume')}
                  </TableActionButton>
                )}
                {isReleaseDeletable(release?.status) && can(PERMISSIONS.DELETE_RELEASE) && (
                  <TableActionButton icon={LuTrash2} iconClassName="text-(--danger)" onClick={(e) => {
                    e.preventDefault();
                    if (release?.id) {
                      dispatch(setSelectedRelease(release));
                      dispatch(setDeleteReleaseModal(true));
                    }
                  }}>
                    {t('action.delete')}
                  </TableActionButton>
                )}
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [can, dispatch, t]
  );

  return { releaseColumns };
};
