import { useId, useMemo } from 'react';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/i18n';
import {
  ALL_PERMISSIONS,
  groupPermissions,
  humanizePermission,
} from '@/pages/roles/permissionAreas';

interface PermissionGroupsProps {
  /** Names of the permissions that are granted. */
  granted: string[];
  /** `view` lists what is granted; `edit` shows every permission with a switch. */
  mode?: 'view' | 'edit';
  disabled?: boolean;
  onToggle?: (permission: string, checked: boolean) => void;
}

/** Permissions grouped by the area they act on. */
const PermissionGroups = ({
  granted,
  mode = 'view',
  disabled,
  onToggle,
}: PermissionGroupsProps) => {
  const { t } = useI18n();
  const baseId = useId();

  const label = (name: string) => {
    const key = `pages.roles.permission.${name}`;
    const translated = t(key);
    return translated === key ? humanizePermission(name) : translated;
  };

  const grantedSet = useMemo(() => new Set(granted), [granted]);
  const groups = useMemo(
    () =>
      groupPermissions(
        mode === 'edit' ? [...ALL_PERMISSIONS, ...granted] : granted,
      ),
    [granted, mode],
  );

  if (groups.length === 0) {
    return (
      <p className="type-body text-(--muted)">
        {t('pages.roles.permissions.none')}
      </p>
    );
  }

  if (mode === 'view') {
    return (
      <dl className="flex flex-col">
        {groups.map((group) => (
          <div
            key={group.area}
            className="grid gap-x-6 gap-y-1 border-b border-(--line) py-3 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[160px_minmax(0,1fr)]"
          >
            <dt className="type-meta">{t(`pages.roles.area.${group.area}`)}</dt>
            <dd>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {group.permissions.map((name) => (
                  <li key={name} className="type-body text-(--ink)">
                    {label(name)}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <fieldset key={group.area} className="min-w-0">
          <legend className="mb-1 type-meta">
            {t(`pages.roles.area.${group.area}`)}
          </legend>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {group.permissions.map((name) => {
              const labelId = `${baseId}-${name}`;
              return (
                <li
                  key={name}
                  className="flex min-h-9 items-center justify-between gap-3 py-1"
                >
                  <span id={labelId} className="type-body text-(--ink)">
                    {label(name)}
                  </span>
                  <Switch
                    checked={grantedSet.has(name)}
                    disabled={disabled}
                    aria-labelledby={labelId}
                    onCheckedChange={(checked) => onToggle?.(name, checked)}
                  />
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
};

export default PermissionGroups;
