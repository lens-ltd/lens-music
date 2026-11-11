import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import Table from '@/components/table/Table';
import { Heading } from '@/components/text/Headings';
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
      <main className="w-full flex flex-col gap-4">
        <nav className="w-full flex items-center gap-3 justify-between">
          <div>
            <Heading>{t('pages.invitations.title')}</Heading>
            <p className="type-meta mt-1">
              {t('pages.invitations.description')}
            </p>
          </div>
          <Button icon={LuPlus} primary route="/users/invitations/create">
            {t('pages.invitations.create')}
          </Button>
        </nav>

        <section className="w-full flex flex-col gap-3">
          <div className="w-full max-w-[220px]">
            <Select
              label={t('pages.invitations.status')}
              options={INVITATION_STATUS_OPTIONS.map((option) => ({
                label: (() => {
                  const key = `status.${option.value.toLowerCase()}`;
                  const translated = t(key);
                  return translated === key ? option.label : translated;
                })(),
                value: option.value,
              }))}
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder={t('pages.invitations.filterStatus')}
            />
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
        </section>
        <RevokeUserInvitation
          isRevoking={isRevoking}
          onConfirm={handleRevoke}
        />
        <DeclineUserInvitation
          isDeclining={isRevoking}
          onConfirm={handleRevoke}
        />
      </main>
    </UserLayout>
  );
};

export default UserInvitationsPage;
