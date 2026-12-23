import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import CustomPopover from '@/components/inputs/CustomPopover';
import TableActionButton from '@/components/inputs/TableActionButton';
import { getCountryName } from '@/constants/countries.constants';
import { ellipsisHClassName } from '@/constants/input.constants';
import { useI18n } from '@/i18n/i18n';
import { Label } from '@/types/models/label.types';
import { formatDate } from '@/utils/strings.helper';
import { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';

import { LuEllipsis, LuSquarePen } from 'react-icons/lu';

interface UseLabelColumnsProps {
  onEdit: (label: Label) => void;
}

export const useLabelColumns = ({ onEdit }: UseLabelColumnsProps) => {
  const { t } = useI18n();
  const canManage = useCan()(PERMISSIONS.MANAGE_LABEL);

  const labelColumns = useMemo<ColumnDef<Label>[]>(
    () => {
      const columns: ColumnDef<Label>[] = [
      {
        header: t('table.name'),
        accessorKey: 'name',
        cell: ({ row }) => row.original.name || '—',
      },
      {
        header: t('table.email'),
        accessorKey: 'email',
        cell: ({ row }) => row.original.email || '—',
      },
      {
        header: t('pages.labels.country'),
        accessorKey: 'country',
        cell: ({ row }) =>
          (row.original.country && getCountryName(row.original.country)) || '—',
      },
      {
        header: t('table.lastUpdated'),
        accessorKey: 'updatedAt',
        cell: ({ row }) =>
          row.original.updatedAt
            ? formatDate(row.original.updatedAt, 'D MMM YYYY')
            : '—',
      },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row }) => (
          <CustomPopover
            trigger={
              <button
                type="button"
                className={ellipsisHClassName}
                aria-label={t('action.more')}
              >
                <LuEllipsis className="size-4" aria-hidden="true" />
              </button>
            }
          >
            <menu className="m-0 flex w-full flex-col gap-0.5 p-0">
              <TableActionButton
                icon={LuSquarePen}
                onClick={(event) => {
                  event.preventDefault();
                  onEdit(row.original);
                }}
              >
                {t('pages.labels.edit')}
              </TableActionButton>
            </menu>
          </CustomPopover>
        ),
      },
      ];
      // The only action is editing: without it the column would be an empty menu.
      return canManage ? columns : columns.filter((column) => column.header !== t('table.actions'));
    },
    [canManage, onEdit, t],
  );

  return { labelColumns };
};
