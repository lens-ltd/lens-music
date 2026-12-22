import StatusBadge from "@/components/feedbacks/StatusBadge";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "@/pages/contributors/contributorForm";
import { ContributorMembership } from "@/types/models/contributor.types";
import { formatDate } from "@/utils/strings.helper";
import { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { Link } from "react-router-dom";

// MEMBER CONTRIBUTOR MEMBERSHIPS COLUMNS
export const useMemberContributorMembershipsColumns = () => {
  const { t } = useI18n();

  const memberContributorMembershipsColumns = useMemo<
    ColumnDef<ContributorMembership>[]
  >(
    () => [
      {
        header: t("pages.contributors.members.col.group"),
        accessorKey: "parentContributor",
        cell: ({ row }) => (
          <Link
            to={`/contributors/${row.original.parentContributor?.id}`}
            className="text-(--ink) hover:underline focus-visible:underline focus-visible:outline-hidden"
          >
            {getContributorName(row.original.parentContributor) || "—"}
          </Link>
        ),
      },
      {
        header: t("table.status"),
        accessorKey: "status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.memberContributor?.status} />
        ),
      },
      {
        header: t("pages.contributors.members.col.joined"),
        accessorKey: "createdAt",
        cell: ({ row }) => formatDate(row.original.createdAt, "D MMM YYYY"),
      },
    ],
    [t],
  );

  return { memberContributorMembershipsColumns };
};

// PARENT CONTRIBUTOR MEMBERSHIPS COLUMNS
export const useParentContributorMembershipsColumns = () => {
  const { t } = useI18n();

  const parentContributorMembershipsColumns = useMemo<
    ColumnDef<ContributorMembership>[]
  >(
    () => [
      {
        header: t("table.name"),
        accessorKey: "memberContributor",
        cell: ({ row }) =>
          getContributorName(row.original.memberContributor) || "—",
      },
      {
        header: t("table.status"),
        accessorKey: "status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.memberContributor?.status} />
        ),
      },
      {
        header: t("pages.contributors.members.col.joined"),
        accessorKey: "createdAt",
        cell: ({ row }) => formatDate(row.original.createdAt, "D MMM YYYY"),
      },
    ],
    [t],
  );

  return { parentContributorMembershipsColumns };
};
