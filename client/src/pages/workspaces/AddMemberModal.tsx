import { ActionRow } from '@/components/layout/PageFooter';
import { FormEvent, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Select from '@/components/inputs/Select';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useAddWorkspaceMemberMutation } from '@/state/api/apiMutationSlice';
import { WORKSPACE_ROLES, WorkspaceRole } from '@/types/models/workspace.types';
import { apiErrorMessage } from '@/utils/api-error';

interface AddMemberModalProps {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onAdded?: () => void;
}

type AddMemberFormProps = Omit<AddMemberModalProps, 'isOpen'>;

const AddMemberForm = ({ workspaceId, onClose, onAdded }: AddMemberFormProps) => {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('EDITOR');
  const [error, setError] = useState<string>();
  const [addMember, { isLoading }] = useAddWorkspaceMemberMutation();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setError(t('workspaces.members.emailInvalid'));
      return;
    }
    try {
      const { data } = await addMember({ id: workspaceId, email: address, role }).unwrap();
      toast.success(t(`workspaces.members.outcome.${data.outcome}`, { email: address }));
      onAdded?.();
      onClose();
    } catch (failure) {
      setError(apiErrorMessage(failure, t('workspaces.members.addFailed')));
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Input
        label={t('table.email')}
        type="email"
        required
        value={email}
        errorMessage={error}
        onChange={(event) => {
          setEmail(event.target.value);
          setError(undefined);
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Select
          label={t('workspaces.members.role')}
          required
          value={role}
          options={WORKSPACE_ROLES.map((value) => ({ value, label: t(`workspaces.role.${value}`) }))}
          onChange={(value) => setRole(value as WorkspaceRole)}
        />
        <p className="field-help">{t(`workspaces.roleHint.${role}`)}</p>
      </div>
      <ActionRow>
        <Button type="button" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button submit primary isLoading={isLoading}>
          {t('workspaces.members.add')}
        </Button>
      </ActionRow>
    </form>
  );
};

/** Adds someone by email: at once when they have an account, by invitation when not. */
const AddMemberModal = ({ isOpen, ...form }: AddMemberModalProps) => {
  const { t } = useI18n();
  return (
    <Modal isOpen={isOpen} onClose={form.onClose} heading={t('workspaces.members.add')}>
      {/* Mounted with the dialog, so it opens empty and nothing typed is cleared. */}
      <AddMemberForm {...form} />
    </Modal>
  );
};

export default AddMemberModal;
