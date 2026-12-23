import { useId, useMemo } from 'react';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/i18n';
import { areasOf, humanizePermission } from '@/pages/roles/permissionAreas';
import type { PermissionArea } from '@/types/models/role.types';
import { capitalizeString } from '@/utils/strings.helper';

interface PermissionGroupsProps {
  /** Every permission by area, from `GET /permissions`. */
  areas: PermissionArea[];
  /** Names of the permissions that are granted. */
  granted: string[];
  /** `view` lists what is granted; `edit` shows every permission with a switch. */
  mode?: 'view' | 'edit';
  /** Turns every switch off for editing. */
  disabled?: boolean;
  /**
   * When given, only these can be switched: a person cannot add or remove a
   * permission they do not hold themselves.
   */
  editable?: string[];
  /** In `view` mode: for each permission, the roles that grant it. */
  sources?: Record<string, string[]>;
  onToggle?: (permission: string, checked: boolean) => void;
}

/** Permissions grouped by the area they act on. */
const PermissionGroups = ({
  areas,
  granted,
  mode = 'view',
  disabled,
  editable,
  sources,
  onToggle,
}: PermissionGroupsProps) => {
  const { t } = useI18n();
  const baseId = useId();

  const translated = (key: string, fallback: string) => {
    const value = t(key);
    return value === key ? fallback : value;
  };
  const label = (name: string) =>
    translated(`pages.roles.permission.${name}`, humanizePermission(name));
  const areaLabel = (area: string) =>
    translated(`pages.roles.area.${area.toLowerCase()}`, humanizePermission(area));

  const grantedSet = useMemo(() => new Set(granted), [granted]);
  const editableSet = useMemo(() => (editable ? new Set(editable) : null), [editable]);
  const groups = useMemo(
    () =>
      mode === 'edit'
        ? areasOf(areas, [...areas.flatMap((area) => area.permissions), ...granted])
        : areasOf(areas, granted),
    [areas, granted, mode],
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
            <dt className="type-meta">{areaLabel(group.area)}</dt>
            <dd>
              <ul className={sources ? 'flex flex-col gap-1' : 'grid gap-x-6 gap-y-1 sm:grid-cols-2'}>
                {group.permissions.map((name) => (
                  <li
                    key={name}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 type-body text-(--ink)"
                  >
                    <span>{label(name)}</span>
                    {sources?.[name]?.length ? (
                      <span className="type-meta">
                        {t('pages.users.permissions.from', {
                          roles: sources[name].map((role) => capitalizeString(role)).join(', '),
                        })}
                      </span>
                    ) : null}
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
      {groups.map((group) => {
        const switchable = group.permissions.filter(
          (name) => !editableSet || editableSet.has(name),
        );
        const allOn = switchable.length > 0 && switchable.every((name) => grantedSet.has(name));
        const groupLabelId = `${baseId}-${group.area}`;
        return (
          <fieldset key={group.area} className="min-w-0">
            <legend className="mb-1 flex w-full items-center justify-between gap-3">
              <span id={groupLabelId} className="type-meta">
                {areaLabel(group.area)}
              </span>
              {!disabled && switchable.length > 1 && (
                <button
                  type="button"
                  className="type-meta text-(--signal) underline-offset-2 hover:underline"
                  aria-describedby={groupLabelId}
                  onClick={() => switchable.forEach((name) => onToggle?.(name, !allOn))}
                >
                  {t(allOn ? 'pages.roles.permissions.clearArea' : 'pages.roles.permissions.selectArea')}
                </button>
              )}
            </legend>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {group.permissions.map((name) => {
                const labelId = `${baseId}-${name}`;
                const locked = Boolean(editableSet && !editableSet.has(name));
                return (
                  <li
                    key={name}
                    className="flex min-h-9 items-center justify-between gap-3 py-1"
                    title={locked && !disabled ? t('pages.roles.permissions.notYours') : undefined}
                  >
                    <span
                      id={labelId}
                      className={`type-body ${locked && !disabled ? 'text-(--muted)' : 'text-(--ink)'}`}
                    >
                      {label(name)}
                    </span>
                    <Switch
                      checked={grantedSet.has(name)}
                      disabled={disabled || locked}
                      aria-labelledby={labelId}
                      onCheckedChange={(checked) => onToggle?.(name, checked)}
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
};

export default PermissionGroups;
