import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";
import { PERMISSIONS } from "@/constants/permission.constants";
import {
  setAssignUserRoleModal,
  setSelectedUser,
} from "@/state/features/userSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { User } from "@/types/models/user.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { LuEllipsis, LuInfo, LuShield } from 'react-icons/lu';
import { formatPhone } from "@/utils/phone.helper";
import { useI18n } from '@/i18n/i18n';
import StatusBadge from '@/components/feedbacks/StatusBadge';

export const useUserColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { user } = useAppSelector((state) => state.auth);
  const canAssignRole = user?.permissions?.includes(PERMISSIONS.ASSIGN_ROLE);

  const userColumns = useMemo<ColumnDef<User>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: "name",
        cell: ({ row }) => row.original.name || "—",
      },
      {
        header: t('table.email'),
        accessorKey: "email",
        cell: ({ row }) => row.original.email || "—",
      },
      {
        header: t('table.phone'),
        accessorKey: "phoneNumber",
        cell: ({ row }) => formatPhone(row.original.phoneNumber) || "—",
      },
      {
        header: t('pages.users.roles'),
        accessorKey: "roles",
        cell: ({ row }) =>
          (row.original.roles ?? []).map((role) => capitalizeString(role.name)).join(', ') || "—",
      },
      {
        header: t('table.status'),
        accessorKey: "status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.status} />
        ),
      },
      {
        header: t('table.lastUpdated'),
        accessorKey: "updatedAt",
        cell: ({ row }) =>
          row.original.updatedAt
            ? formatDate(row.original?.updatedAt, "D MMM YYYY")
            : "—",
      },
      {
        header: t('table.actions'),
        accessorKey: "actions",
        cell: ({ row }) => {
          return (
            <CustomPopover
              trigger={
                <button type="button" className={ellipsisHClassName} aria-label={t('action.more')}><LuEllipsis className="size-4" aria-hidden="true" /></button>
              }
            >
              <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
                <TableActionButton
                  icon={LuInfo}
                  to={`/users/${row?.original?.id}`}
                >
                  {t('action.viewDetails')}
                </TableActionButton>
                {canAssignRole && row.original.id !== user?.id && (
                  <TableActionButton
                    icon={LuShield}
                    onClick={(e) => {
                      e.preventDefault();
                      dispatch(setSelectedUser(row?.original));
                      dispatch(setAssignUserRoleModal(true));
                    }}
                  >
                    {t('pages.users.roles.change')}
                  </TableActionButton>
                )}
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [dispatch, canAssignRole, user?.id, t],
  );

  return { userColumns };
};
