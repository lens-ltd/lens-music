import { ActionRow } from '@/components/layout/PageFooter';
import { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { useOpenWorkspace, useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import {
  useCancelWorkspaceInvitationMutation,
  useRemoveWorkspaceMemberMutation,
  useUpdateWorkspaceMemberMutation,
} from '@/state/api/apiMutationSlice';
import { useFetchWorkspaceMembersQuery } from '@/state/api/apiQuerySlice';
import { useAppSelector } from '@/state/hooks';
import {
  WORKSPACE_ROLES,
  WorkspaceMember,
  WorkspaceRole,
} from '@/types/models/workspace.types';
import { apiErrorMessage } from '@/utils/api-error';
import AddMemberModal from './AddMemberModal';

/** Who is in the workspace, who is still to join, and leaving it. */
const WorkspaceMembers = ({ workspaceId }: { workspaceId: string }) => {
  const { t } = useI18n();
  const { isOwner, workspaces } = useWorkspace();
  const openWorkspace = useOpenWorkspace();
  const userId = useAppSelector((state) => state.auth.user?.id);
  const { data, isLoading, isError, refetch } = useFetchWorkspaceMembersQuery(
    { id: workspaceId },
    { refetchOnMountOrArgChange: true },
  );
  const [updateMember, { isLoading: isUpdating }] = useUpdateWorkspaceMemberMutation();
  const [removeMember, { isLoading: isRemoving }] = useRemoveWorkspaceMemberMutation();
  const [cancelInvitation] = useCancelWorkspaceInvitationMutation();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<WorkspaceMember>();

  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t('workspaces.members.saveFailed')));
      return false;
    } finally {
      void refetch();
    }
  };

  const changeRole = async (member: WorkspaceMember, role: WorkspaceRole) => {
    const done = await run(() =>
      updateMember({ id: workspaceId, userId: member.userId, role }).unwrap(),
    );
    // Their own role decides what this page offers, so load it again.
    if (done && member.userId === userId) window.location.reload();
  };

  const confirmRemoval = async () => {
    if (!removing) return;
    const leaving = removing.userId === userId;
    const done = await run(() =>
      removeMember({ id: workspaceId, userId: removing.userId }).unwrap(),
    );
    setRemoving(undefined);
    const personal = workspaces.find((workspace) => workspace.isPersonal);
    if (done && leaving && personal) openWorkspace(personal.id);
  };

  const members = data?.data.members ?? [];
  const invitations = data?.data.invitations ?? [];
  const isLeaving = removing?.userId === userId;

  return (
    <SectionCard
      title={t('workspaces.members.title')}
      description={t('workspaces.members.description')}
      action={
        isOwner ? (
          <Button icon={LuPlus} onClick={() => setAdding(true)}>
            {t('workspaces.members.add')}
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('common.loading')}</p>
      ) : isError ? (
        <p className="type-body text-(--muted)">{t('workspaces.members.loadFailed')}</p>
      ) : (
        <ul className="flex flex-col">
          {members.map((member) => {
            const isSelf = member.userId === userId;
            const canChange = isOwner && !member.isWorkspacePerson;
            return (
              <li
                key={member.userId}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--line) py-3 last:border-b-0"
              >
                <div className="min-w-48 flex-1">
                  <p className="truncate type-body text-(--ink)">
                    {member.name}
                    {isSelf && <span className="text-(--muted)"> {t('workspaces.members.you')}</span>}
                  </p>
                  <p className="truncate type-meta">{member.email}</p>
                </div>
                {canChange ? (
                  <div role="group" className="w-36" aria-label={t('workspaces.members.roleOf', { name: member.name })}>
                    <Select
                      value={member.role}
                      readOnly={isUpdating}
                      options={WORKSPACE_ROLES.map((value) => ({
                        value,
                        label: t(`workspaces.role.${value}`),
                      }))}
                      onChange={(value) => void changeRole(member, value as WorkspaceRole)}
                    />
                  </div>
                ) : (
                  <span className="type-body text-(--muted)">{t(`workspaces.role.${member.role}`)}</span>
                )}
                {!member.isWorkspacePerson && (isOwner || isSelf) && (
                  <Button onClick={() => setRemoving(member)}>
                    {t(isSelf ? 'workspaces.members.leave' : 'workspaces.members.remove')}
                  </Button>
                )}
              </li>
            );
          })}
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--line) py-3 last:border-b-0"
            >
              <div className="min-w-48 flex-1">
                <p className="truncate type-body text-(--ink)">{invitation.email}</p>
                <p className="type-meta">{t('workspaces.members.waiting')}</p>
              </div>
              <span className="type-body text-(--muted)">{t(`workspaces.role.${invitation.role}`)}</span>
              <Button
                onClick={() =>
                  void run(() =>
                    cancelInvitation({ id: workspaceId, invitationId: invitation.id }).unwrap(),
                  )
                }
              >
                {t('workspaces.members.cancelInvitation')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AddMemberModal
        workspaceId={workspaceId}
        isOpen={adding}
        onClose={() => setAdding(false)}
        onAdded={() => void refetch()}
      />
      <Modal
        isOpen={Boolean(removing)}
        onClose={() => setRemoving(undefined)}
        heading={t(isLeaving ? 'workspaces.members.leave' : 'workspaces.members.remove')}
      >
        <div className="flex flex-col gap-4">
          <p className="type-body text-(--muted)">
            {t(isLeaving ? 'workspaces.members.leaveBody' : 'workspaces.members.removeBody', {
              name: removing?.name ?? '',
            })}
          </p>
          <ActionRow>
            <Button onClick={() => setRemoving(undefined)}>{t('common.cancel')}</Button>
            <Button danger isLoading={isRemoving} onClick={() => void confirmRemoval()}>
              {t(isLeaving ? 'workspaces.members.leave' : 'workspaces.members.remove')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </SectionCard>
  );
};

export default WorkspaceMembers;
