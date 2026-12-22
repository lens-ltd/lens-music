import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useCan } from "@/hooks/auth/useCan";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "@/pages/contributors/contributorForm";
import ContributorVerification from "@/pages/contributors/ContributorVerification";
import {
  setDeleteContributorModal,
  setRejectContributorModal,
  setSelectedContributor,
  setVerifyContributorModal,
} from "@/state/features/contributorSlice";
import { useAppDispatch } from "@/state/hooks";
import {
  Contributor,
  ContributorType,
  ContributorVerificationStatus,
} from "@/types/models/contributor.types";
import { UnknownAction } from "@reduxjs/toolkit";
import { ColumnDef } from "@tanstack/react-table";
import { MouseEventHandler, useMemo } from "react";
import { Link } from "react-router-dom";

import {
  LuBadgeCheck,
  LuCircleCheck,
  LuCircleX,
  LuEllipsis,
  LuSquarePen,
  LuTrash2,
  LuUsers,
} from "react-icons/lu";

/**
 * The whole row opens the contributor: the name is a link whose hit area is
 * stretched over the row, so the row needs `contributorRowClassName`.
 */
export const contributorRowClassName = "relative";

// CONTRIBUTOR COLUMNS
export const useContributorColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const can = useCan();
  const canVerify = can(PERMISSIONS.VERIFY_CONTRIBUTOR);
  const canUpdate = can(PERMISSIONS.UPDATE_CONTRIBUTOR);
  const canDelete = can(PERMISSIONS.DELETE_CONTRIBUTOR);

  const contributorColumns = useMemo<ColumnDef<Contributor>[]>(() => {
    const columns: ColumnDef<Contributor>[] = [
      {
        header: t("table.name"),
        accessorKey: "name",
        cell: ({ row }) => (
          <Link
            to={`/contributors/${row.original.id}`}
            className="text-(--ink) after:absolute after:inset-0 focus-visible:underline focus-visible:outline-hidden"
          >
            {getContributorName(row.original) || "—"}
          </Link>
        ),
      },
      {
        header: t("table.type"),
        accessorKey: "type",
        cell: ({ row }) =>
          row.original.type
            ? t(`pages.contributors.type.${row.original.type.toLowerCase()}`)
            : "—",
      },
      {
        header: t("pages.contributors.col.verification"),
        accessorKey: "verificationStatus",
        cell: ({ row }) => (
          <ContributorVerification status={row.original.verificationStatus} />
        ),
      },
    ];

    // Without a permission the menu would be empty, so the column is left out.
    if (!canVerify && !canUpdate && !canDelete) return columns;

    columns.push({
      header: () => <span className="sr-only">{t("table.actions")}</span>,
      accessorKey: "actions",
      cell: ({ row }) => {
        const contributor = row.original;
        const status = contributor.verificationStatus;
        const showVerify =
          canVerify && status !== ContributorVerificationStatus.VERIFIED;
        const showReject =
          canVerify && status !== ContributorVerificationStatus.NOT_VERIFIED;
        const showMembers =
          canUpdate && contributor.type === ContributorType.GROUP;
        const awaitingReview =
          status === ContributorVerificationStatus.PENDING_VERIFICATION;

        const open = (
          action: (isOpen: boolean) => UnknownAction,
        ): MouseEventHandler<HTMLAnchorElement> =>
          (event) => {
            event.preventDefault();
            if (!contributor.id) return;
            dispatch(setSelectedContributor(contributor));
            dispatch(action(true));
          };

        return (
          <div className="flex justify-end">
            <CustomPopover
              trigger={
                <button
                  type="button"
                  className={`${ellipsisHClassName} relative z-[1]`}
                  aria-label={t("action.more")}
                >
                  <LuEllipsis className="size-4" aria-hidden="true" />
                </button>
              }
            >
              <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
                {canUpdate && (
                  <TableActionButton
                    icon={LuSquarePen}
                    to={`/contributors/${contributor.id}/update`}
                  >
                    {t("pages.contributors.action.edit")}
                  </TableActionButton>
                )}
                {showMembers && (
                  <TableActionButton
                    icon={LuUsers}
                    to={`/contributors/${contributor.id}/memberships`}
                  >
                    {t("pages.contributors.action.members")}
                  </TableActionButton>
                )}
                {showVerify && (
                  <TableActionButton
                    icon={awaitingReview ? LuCircleCheck : LuBadgeCheck}
                    onClick={open(setVerifyContributorModal)}
                  >
                    {t(
                      awaitingReview
                        ? "pages.contributors.action.approveVerification"
                        : "pages.contributors.action.verify",
                    )}
                  </TableActionButton>
                )}
                {showReject && (
                  <TableActionButton
                    icon={LuCircleX}
                    onClick={open(setRejectContributorModal)}
                  >
                    {t("pages.contributors.action.reject")}
                  </TableActionButton>
                )}
                {canDelete && (
                  <TableActionButton
                    icon={LuTrash2}
                    iconClassName="size-4 text-(--danger)"
                    onClick={open(setDeleteContributorModal)}
                  >
                    {t("action.delete")}
                  </TableActionButton>
                )}
              </menu>
            </CustomPopover>
          </div>
        );
      },
    });

    return columns;
  }, [dispatch, t, canVerify, canUpdate, canDelete]);

  return { contributorColumns };
};
