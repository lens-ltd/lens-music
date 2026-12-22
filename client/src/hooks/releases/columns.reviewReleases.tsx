import { useMemo } from "react";
import {
  setApproveReleaseModal,
  setRejectReleaseModal,
  setSelectedRelease,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { Release } from "@/types/models/release.types";
import { ColumnDef, Row } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import CoverThumb from "@/components/layout/CoverThumb";
import { useI18n } from "@/i18n/i18n";
import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";
import { PERMISSIONS } from "@/constants/permission.constants";

import { LuCircleCheck, LuCircleX, LuEllipsis, LuInfo } from 'react-icons/lu';

export const useReviewReleaseColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { user } = useAppSelector((state) => state.auth);
  const permissions = user?.permissions ?? [];

  const canApprove = permissions.includes(PERMISSIONS.APPROVE_RELEASE);
  const canReject = permissions.includes(PERMISSIONS.REJECT_RELEASE);

  const reviewReleaseColumns = useMemo<ColumnDef<Release>[]>(
    () => [
      {
        header: t('table.release'),
        accessorKey: "title",
        cell: ({ row }) => (
          <span className="flex min-w-40 items-center gap-3">
            <CoverThumb url={row.original.coverArtUrl} />
            <Link
              to={`/releases/${row.original.id}/review`}
              className="truncate text-(--ink) underline-offset-4 hover:underline"
            >
              {row.original.title}
            </Link>
          </span>
        ),
      },
      {
        header: t('pages.review.submittedBy'),
        accessorKey: "createdBy",
        cell: ({ row }) =>
          row?.original?.createdBy?.name ||
          row?.original?.createdBy?.email ||
          "—",
      },
      {
        header: t('table.type'),
        accessorKey: "type",
        cell: ({ row }) => capitalizeString(row?.original?.type),
      },
      {
        header: t('pages.review.submitted'),
        accessorKey: "submittedAt",
        cell: ({ row }) => {
          const submitted = row.original.submittedAt ?? row.original.updatedAt;
          return (
            <span className="whitespace-nowrap">
              {formatDate(submitted, "D MMM YYYY")}
            </span>
          );
        },
      },
      {
        header: t('pages.review.waiting'),
        accessorKey: "age",
        cell: ({ row }) => {
          const submitted = row.original.submittedAt ?? row.original.updatedAt;
          const days = submitted
            ? Math.max(0, Math.floor((Date.now() - new Date(submitted).getTime()) / 86_400_000))
            : 0;
          return (
            <span className="whitespace-nowrap">
              {days === 0
                ? t('pages.review.today')
                : t(days === 1 ? 'pages.review.day' : 'pages.review.days', { count: days })}
            </span>
          );
        },
      },
      {
        header: () => <span className="sr-only">{t('table.actions')}</span>,
        accessorKey: "actions",
        cell: ({ row }: { row: Row<Release> }) => {
          return (
            <CustomPopover
              trigger={
                <button type="button" className={ellipsisHClassName} aria-label={t('action.more')}><LuEllipsis className="size-4" aria-hidden="true" /></button>
              }
            >
              <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
                <TableActionButton
                  icon={LuInfo}
                  to={`/releases/${row?.original?.id}/review`}
                >
                  {t('pages.review.open')}
                </TableActionButton>
                {canApprove && (
                  <TableActionButton
                    icon={LuCircleCheck}
                    iconClassName="text-(--success) type-body"
                    onClick={(e) => {
                      e.preventDefault();
                      if (row?.original?.id) {
                        dispatch(setSelectedRelease(row.original));
                        dispatch(setApproveReleaseModal(true));
                      }
                    }}
                  >
                    {t('pages.review.approve')}
                  </TableActionButton>
                )}
                {canReject && (
                  <TableActionButton
                    icon={LuCircleX}
                    iconClassName="text-(--danger) type-body"
                    onClick={(e) => {
                      e.preventDefault();
                      if (row?.original?.id) {
                        dispatch(setSelectedRelease(row.original));
                        dispatch(setRejectReleaseModal(true));
                      }
                    }}
                  >
                    {t('pages.review.requestChanges')}
                  </TableActionButton>
                )}
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [dispatch, canApprove, canReject, t]
  );

  return { reviewReleaseColumns };
};
