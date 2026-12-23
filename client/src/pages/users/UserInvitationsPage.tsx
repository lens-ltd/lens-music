import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import Table from '@/components/table/Table';
import { INVITATION_STATUS_OPTIONS } from '@/constants/invitation.constants';
import UserLayout from '@/containers/UserLayout';
import { useUserInvitationColumns } from '@/hooks/users/columns.userInvitations';
import {
  useFetchUserInvitations,
  useUserInvitationTableActions,
} from '@/hooks/users/userInvitations.hooks';
import DeclineUserInvitation from '@/pages/users/DeclineUserInvitation';
import RevokeUserInvitation from '@/pages/users/RevokeUserInvitation';
import {
  setDeclineInvitationModal,
  setRevokeInvitationModal,
  setSelectedUserInvitation,
} from '@/state/features/userInvitationSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import { useCallback, useEffect, useState } from 'react';

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const UserInvitationsPage = () => {
  const { t } = useI18n();
  const can = useCan();
  // STATE
  const dispatch = useAppDispatch();
  const { userInvitationsList } = useAppSelector((state) => state.userInvitation);
  const [statusFilter, setStatusFilter] = useState('');

  // FETCH INVITATIONS
  const {
    fetchInvitations,
    isFetching,
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
  } = useFetchUserInvitations();

  const refreshInvitations = useCallback(() => {
    fetchInvitations({ page, size, ...(statusFilter ? { status: statusFilter } : {}) });
  }, [fetchInvitations, page, size, statusFilter]);

  // TABLE ACTIONS
  const {
    handleApprove,
    handleRevoke,
    handleRetry,
    isApproving,
    isRevoking,
    isRetrying,
  } = useUserInvitationTableActions({
    onSuccess: refreshInvitations,
  });

  // FETCH INVITATIONS
  useEffect(() => {
    refreshInvitations();
  }, [refreshInvitations]);

  const openRevokeModal = useCallback(
    (id: string) => {
      const invitation = userInvitationsList.find((item) => item.id === id);
      if (!invitation) {
        return;
      }
      dispatch(setSelectedUserInvitation(invitation));
      dispatch(setRevokeInvitationModal(true));
    },
    [dispatch, userInvitationsList],
  );

  const openDeclineModal = useCallback(
    (id: string) => {
      const invitation = userInvitationsList.find((item) => item.id === id);
      if (!invitation) {
        return;
      }
      dispatch(setSelectedUserInvitation(invitation));
      dispatch(setDeclineInvitationModal(true));
    },
    [dispatch, userInvitationsList],
  );

  // COLUMNS
  const { userInvitationColumns } = useUserInvitationColumns({
    onApprove: (id) => void handleApprove(id),
    onDecline: openDeclineModal,
    onRevoke: openRevokeModal,
    onRetry: (email) => void handleRetry(email),
    isApproving,
    isRevoking,
    isRetrying,
  });

  return (
    <UserLayout>
      <PageHeader
        title={t('pages.invitations.title')}
        description={t('pages.invitations.description')}
        action={
          can(PERMISSIONS.CREATE_INVITATION) ? (
            <Button icon={LuPlus} primary route="/users/invitations/create">
              {t('pages.invitations.create')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          {/* Select has no unmarked label, so the group names the filter. */}
          <div
            role="group"
            aria-label={t('pages.invitations.filterStatus')}
            className="w-full sm:w-56"
          >
            <Select
              options={INVITATION_STATUS_OPTIONS.map((option) => ({
                label: option.value
                  ? t(`status.${option.value.toLowerCase()}`)
                  : t('pages.invitations.allStatuses'),
                value: option.value,
              }))}
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder={t('pages.invitations.filterStatus')}
            />
          </div>
        </div>

        <Table
          columns={userInvitationColumns}
          data={userInvitationsList}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          isLoading={isFetching}
          noDataMessage={t('pages.invitations.empty')}
        />
        <RevokeUserInvitation
          isRevoking={isRevoking}
          onConfirm={handleRevoke}
        />
        <DeclineUserInvitation
          isDeclining={isRevoking}
          onConfirm={handleRevoke}
        />
      </div>
    </UserLayout>
  );
};

export default UserInvitationsPage;
