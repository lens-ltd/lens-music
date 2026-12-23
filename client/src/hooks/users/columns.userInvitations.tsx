import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import CustomPopover from '@/components/inputs/CustomPopover';
import TableActionButton from '@/components/inputs/TableActionButton';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import { ellipsisHClassName } from '@/constants/input.constants';
import { useI18n } from '@/i18n/i18n';
import { formatDate } from '@/utils/strings.helper';
import { UserInvitation } from '@/types/models/invitation.types';
import { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';

import { LuBan, LuCircleCheck, LuEllipsis, LuRotateCw } from 'react-icons/lu';
import { formatPhone } from '@/utils/phone.helper';

const DATE_FORMAT = 'D MMM YYYY';

export const useUserInvitationColumns = ({
  onApprove,
  onDecline,
  onRevoke,
  onRetry,
  isApproving,
  isRevoking,
  isRetrying,
}: {
  onApprove: (id: string) => void;
  onDecline: (id: string) => void;
  onRevoke: (id: string) => void;
  onRetry: (email: string) => void;
  isApproving: boolean;
  isRevoking: boolean;
  isRetrying: boolean;
}) => {
  const { t } = useI18n();
  const can = useCan();

  const userInvitationColumns = useMemo<ColumnDef<UserInvitation>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: 'name',
        cell: ({ row }) => row.original.name || '—',
      },
      {
        header: t('table.email'),
        accessorKey: 'email',
      },
      {
        header: t('table.phone'),
        accessorKey: 'phoneNumber',
        cell: ({ row }) => formatPhone(row.original.phoneNumber) || '—',
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: t('table.expiresOn'),
        accessorKey: 'expiresAt',
        cell: ({ row }) =>
          row.original.expiresAt
            ? formatDate(row.original.expiresAt, DATE_FORMAT)
            : '—',
      },
      {
        header: t('table.completedOn'),
        accessorKey: 'completedAt',
        cell: ({ row }) =>
          row.original.completedAt
            ? formatDate(String(row.original.completedAt), DATE_FORMAT)
            : '—',
      },
      {
        header: t('table.createdOn'),
        accessorKey: 'createdAt',
        cell: ({ row }) => formatDate(row.original.createdAt, DATE_FORMAT) || '—',
      },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row }) => {
          const invitation = row.original;
          const { status } = invitation;

          // Completed and revoked invitations have nothing left to do.
          if (!['REQUESTED', 'PENDING', 'FAILED'].includes(status)) {
            return null;
          }

          return (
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
                {status === 'REQUESTED' && can(PERMISSIONS.APPROVE_INVITATION) && (
                  <TableActionButton
                    icon={LuCircleCheck}
                    onClick={(e) => {
                      e.preventDefault();
                      if (!isApproving) onApprove(invitation.id);
                    }}
                  >
                    {t('pages.invitations.action.approve')}
                  </TableActionButton>
                )}
                {status === 'REQUESTED' && can(PERMISSIONS.REVOKE_INVITATION) && (
                  <TableActionButton
                    icon={LuBan}
                    iconClassName="size-4 text-(--danger)"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!isRevoking) onDecline(invitation.id);
                    }}
                  >
                    {t('pages.invitations.action.decline')}
                  </TableActionButton>
                )}
                {status === 'PENDING' && can(PERMISSIONS.REVOKE_INVITATION) && (
                  <TableActionButton
                    icon={LuBan}
                    iconClassName="size-4 text-(--danger)"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!isRevoking) onRevoke(invitation.id);
                    }}
                  >
                    {t('pages.invitations.action.revoke')}
                  </TableActionButton>
                )}
                {status === 'FAILED' && can(PERMISSIONS.CREATE_INVITATION) && (
                  <TableActionButton
                    icon={LuRotateCw}
                    onClick={(e) => {
                      e.preventDefault();
                      if (!isRetrying) onRetry(invitation.email);
                    }}
                  >
                    {t('pages.invitations.action.resend')}
                  </TableActionButton>
                )}
              </menu>
            </CustomPopover>
          );
        },
      },
    ],
    [
      can,
      isApproving,
      isRetrying,
      isRevoking,
      onApprove,
      onDecline,
      onRetry,
      onRevoke,
      t,
    ],
  );

  return { userInvitationColumns };
};
