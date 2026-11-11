import CustomPopover from "@/components/inputs/CustomPopover";
import TableActionButton from "@/components/inputs/TableActionButton";
import { ellipsisHClassName } from "@/constants/input.constants";
import { setDeleteRoleModal, setSelectedRole } from "@/state/features/roleSlice";
import { useAppDispatch } from "@/state/hooks";
import { Role } from "@/types/models/role.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { LuEllipsis, LuInfo, LuSquarePen, LuTrash2 } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

export const useRoleColumns = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();

  const roleColumns = useMemo<ColumnDef<Role>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: "name",
        cell: ({ row }) => capitalizeString(row.original.name) || "—",
      },
      {
        header: t('table.description'),
        accessorKey: "description",
        cell: ({ row }) => row.original.description || "—",
      },
      {
        header: t('table.permissions'),
        accessorKey: "permissions",
        cell: ({ row }) => {
          const permissions = row.original.permissions || [];
          const count = permissions.length;
          return count > 0 ? t(count === 1 ? 'table.permission' : 'table.permissionPlural', { count }) : "—";
        },
      },
      {
        header: t('table.created'),
        accessorKey: "createdAt",
        cell: ({ row }) =>
          row.original.createdAt
            ? formatDate(row.original.createdAt, "DD/MM/YYYY HH:mm")
            : "—",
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
                  to={`/roles/${row?.original?.id}`}
                >
                  {t('action.viewDetails')}
                </TableActionButton>
                <TableActionButton
                  icon={LuSquarePen}
                  to={`/roles/${row?.original?.id}/edit`}
                >
                  {t('action.editRole')}
                </TableActionButton>
                <TableActionButton
                  icon={LuTrash2}
                  iconClassName="text-(--danger) text-[13px]"
                  onClick={(e) => {
                    e.preventDefault();
                    if (row?.original?.id) {
                      dispatch(setSelectedRole(row.original));
                      dispatch(setDeleteRoleModal(true));
                    }
                  }}
                >
                  {t('action.delete')}
                </TableActionButton>
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [dispatch, t],
  );

  return { roleColumns };
};
