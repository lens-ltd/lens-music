import { FormEvent, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import Input from '@/components/inputs/Input';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { useLabelOptions } from '@/hooks/labels/labelOptions.hooks';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { useUpdateWorkspaceMutation } from '@/state/api/apiMutationSlice';
import { useGetWorkspaceQuery } from '@/state/api/apiQuerySlice';
import { WORKSPACE_TYPES, type WorkspaceDetail, type WorkspaceType } from '@/types/models/workspace.types';
import { apiErrorMessage } from '@/utils/api-error';
import WorkspaceMembers from './WorkspaceMembers';

const NO_LABEL = '__none__';

const SettingsForm = ({ workspace }: { workspace: WorkspaceDetail }) => {
  const { t } = useI18n();
  const can = useCan();
  const readsLabels = can(PERMISSIONS.READ_LABEL);
  const [name, setName] = useState(workspace.name);
  const [type, setType] = useState<WorkspaceType>(workspace.type);
  const [defaultLabelId, setDefaultLabelId] = useState(workspace.defaultLabel?.id ?? '');
  const labels = useLabelOptions({
    isActive: readsLabels,
    workspaceId: workspace.id,
    selected: workspace.defaultLabel
      ? { value: workspace.defaultLabel.id, label: workspace.defaultLabel.name }
      : undefined,
  });
  const [error, setError] = useState<string>();
  const [updateWorkspace, { isLoading }] = useUpdateWorkspaceMutation();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('workspaces.nameRequired'));
      return;
    }
    try {
      await updateWorkspace({
        id: workspace.id,
        body: { name: name.trim(), type, defaultLabelId: defaultLabelId || null },
      }).unwrap();
      toast.success(t('workspaces.saved'));
      // The name and type show in the sidebar of every page.
      window.location.reload();
    } catch (failure) {
      setError(apiErrorMessage(failure, t('workspaces.saveFailed')));
    }
  };

  return (
    <form className="grid items-start gap-4 sm:grid-cols-2" onSubmit={save} noValidate>
      <Input
        label={t('table.name')}
        required
        value={name}
        errorMessage={error}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Select
          label={t('table.type')}
          required
          value={type}
          options={WORKSPACE_TYPES.map((value) => ({
            value,
            label: t(`workspaces.type.${value}`),
          }))}
          onChange={(value) => setType(value as WorkspaceType)}
        />
        <p className="field-help">{t(`workspaces.typeHint.${type}`)}</p>
      </div>
      {(labels.hasOptions || defaultLabelId) && (
        <div className="flex flex-col gap-1.5">
          <Combobox
            label={t('workspaces.defaultLabel')}
            value={defaultLabelId || NO_LABEL}
            options={[
              { value: NO_LABEL, label: t('workspaces.noDefaultLabel') },
              ...labels.options,
            ]}
            onSearchChange={labels.onSearchChange}
            triggerLabel={labels.labelOf(defaultLabelId)}
            onChange={(value) => setDefaultLabelId(value === NO_LABEL ? '' : value)}
          />
          <p className="field-help">{t('workspaces.defaultLabelHint')}</p>
        </div>
      )}
      <div className="flex justify-end sm:col-span-2">
        <Button submit primary isLoading={isLoading}>
          {t('workspaces.save')}
        </Button>
      </div>
    </form>
  );
};

/** The open workspace: its settings and the people in it. */
const WorkspacePage = () => {
  const { t } = useI18n();
  const { active, isOwner } = useWorkspace();
  const { data, isError } = useGetWorkspaceQuery(
    { id: active?.id ?? '' },
    { skip: !active, refetchOnMountOrArgChange: true },
  );
  const workspace = data?.data;

  return (
    <UserLayout>
      <PageHeader title={active?.name ?? t('nav.workspace')} description={t('workspaces.description')} />
      <div className="flex w-full flex-col gap-6">
        <SectionCard title={t('workspaces.settings')}>
          {isError ? (
            <p className="type-body text-(--muted)">{t('workspaces.loadFailed')}</p>
          ) : !workspace || !active ? (
            <p className="type-body text-(--muted)">{t('common.loading')}</p>
          ) : isOwner ? (
            <SettingsForm key={workspace.id} workspace={workspace} />
          ) : (
            <KeyValueList>
              <KeyValuePair keyText="name" label={t('table.name')} valueText={workspace.name} />
              <KeyValuePair keyText="type" label={t('table.type')} valueText={t(`workspaces.type.${workspace.type}`)} />
              <KeyValuePair keyText="defaultLabel" label={t('workspaces.defaultLabel')} valueText={workspace.defaultLabel?.name ?? '—'} />
              <KeyValuePair keyText="role" label={t('workspaces.yourRole')} valueText={t(`workspaces.role.${active.role}`)} />
            </KeyValueList>
          )}
        </SectionCard>
        {active && <WorkspaceMembers workspaceId={active.id} />}
      </div>
    </UserLayout>
  );
};

export default WorkspacePage;
