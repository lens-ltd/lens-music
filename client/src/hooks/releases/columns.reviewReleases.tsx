import { useMemo } from "react";
import { Release } from "@/types/models/release.types";
import { ColumnDef } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import CoverThumb from "@/components/layout/CoverThumb";
import { useI18n } from "@/i18n/i18n";

import ContributorVerification from "@/pages/contributors/ContributorVerification";

export const useReviewReleaseColumns = () => {
  const { t } = useI18n();
  const reviewReleaseColumns = useMemo<ColumnDef<Release>[]>(
    () => [
      {
        header: t('table.release'),
        accessorKey: "title",
        cell: ({ row }) => (
          <span className="flex min-w-40 items-center gap-3">
            <CoverThumb url={row.original.coverArtUrl} />
            <span className="min-w-0">
              <Link
                to={`/releases/${row.original.id}/review`}
                className="block truncate text-(--ink) underline-offset-4 hover:underline"
              >
                {row.original.title}
              </Link>
              {row.original.revisionOfId && (
                <span className="block type-meta">{t('releaseChange.queue')}</span>
              )}
            </span>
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
        header: t('pages.review.artists'),
        accessorKey: "artistsVerified",
        cell: ({ row }) => (
          <ContributorVerification
            status={
              row.original.artistsVerified == null
                ? undefined
                : row.original.artistsVerified
                  ? "VERIFIED"
                  : "NOT_VERIFIED"
            }
          />
        ),
      },
      {
        header: t('pages.review.reviewer'),
        accessorKey: "reviewClaimedBy",
        cell: ({ row }) =>
          row.original.reviewClaimedBy?.name ?? (
            <span className="text-(--muted)">{t('pages.verification.unclaimed')}</span>
          ),
      },
    ],
    [t]
  );

  return { reviewReleaseColumns };
};
