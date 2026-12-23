import { ActionRow } from '@/components/layout/PageFooter';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuBuilding2, LuCheck, LuChevronsUpDown, LuPlus, LuSettings, LuUser } from 'react-icons/lu';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Select from '@/components/inputs/Select';
import Modal from '@/components/modals/Modal';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOpenWorkspace, useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { useCreateWorkspaceMutation } from '@/state/api/apiMutationSlice';
import { WORKSPACE_TYPES, type WorkspaceType } from '@/types/models/workspace.types';
import { apiErrorMessage } from '@/utils/api-error';

const itemClass =
  'flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left type-body text-(--ink) hover:bg-(--surface)';

/** Which workspace is open, the others to move to, and making a new one. */
const WorkspaceSwitcher = ({ expanded }: { expanded: boolean }) => {
  const { t } = useI18n();
  const { workspaces, active } = useWorkspace();
  const openWorkspace = useOpenWorkspace();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<WorkspaceType>('LABEL');
  const [error, setError] = useState<string>();
  const [createWorkspace, { isLoading }] = useCreateWorkspaceMutation();

  if (!active) return <div className="h-10" aria-hidden="true" />;

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('workspaces.nameRequired'));
      return;
    }
    try {
      const { data } = await createWorkspace({ name: name.trim(), type }).unwrap();
      openWorkspace(data.id, '/workspace');
    } catch (failure) {
      setError(apiErrorMessage(failure, t('workspaces.createFailed')));
    }
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              'flex h-10 w-full cursor-pointer items-center gap-2 rounded-md text-left transition-colors duration-(--dur-state) hover:bg-(--surface)',
              expanded ? 'px-2' : 'justify-center px-0',
            )}
            aria-label={t('workspaces.switch', { name: active.name })}
            title={expanded ? undefined : active.name}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-(--signal-soft) type-meta text-(--signal)">
              {active.name.charAt(0).toUpperCase()}
            </span>
            {expanded && (
              <>
                <span className="min-w-0 flex-1 truncate type-body text-(--ink)">{active.name}</span>
                <LuChevronsUpDown className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-1.5">
          <p className="px-2 py-1 type-meta">{t('workspaces.title')}</p>
          <ul className="max-h-72 overflow-y-auto">
            {workspaces.map((workspace) => {
              const isActive = workspace.id === active.id;
              const TypeIcon = workspace.type === 'LABEL' ? LuBuilding2 : LuUser;
              return (
                <li key={workspace.id}>
                  <button
                    type="button"
                    className={itemClass}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => (isActive ? setOpen(false) : openWorkspace(workspace.id))}
                  >
                    <TypeIcon className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{workspace.name}</span>
                      <span className="block type-meta">
                        {workspace.isPersonal ? t('workspaces.personal') : t(`workspaces.role.${workspace.role}`)}
                      </span>
                    </span>
                    {isActive && <LuCheck className="size-4 shrink-0 text-(--signal)" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 border-t border-(--line) pt-1">
            <Link to="/workspace" className={itemClass} onClick={() => setOpen(false)}>
              <LuSettings className="size-4 text-(--muted)" aria-hidden="true" />
              {t('nav.workspace')}
            </Link>
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                setCreating(true);
              }}
            >
              <LuPlus className="size-4 text-(--muted)" aria-hidden="true" />
              {t('workspaces.create')}
            </button>
          </div>
        </PopoverContent>
      </Popover>

      <Modal isOpen={creating} onClose={() => setCreating(false)} heading={t('workspaces.create')}>
        <form className="flex flex-col gap-4" onSubmit={create} noValidate>
          <p className="type-body text-(--muted)">{t('workspaces.createHint')}</p>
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
          <ActionRow>
            <Button type="button" onClick={() => setCreating(false)}>
              {t('common.cancel')}
            </Button>
            <Button submit primary isLoading={isLoading}>
              {t('workspaces.create')}
            </Button>
          </ActionRow>
        </form>
      </Modal>
    </>
  );
};

export default WorkspaceSwitcher;
