import type { FormEvent } from 'react';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import TextArea from '@/components/inputs/TextArea';
import SectionCard from '@/components/layout/SectionCard';
import { useI18n } from '@/i18n/i18n';
import PermissionGroups from '@/pages/roles/PermissionGroups';
import { useFetchPermissionAreasQuery } from '@/state/api/apiQuerySlice';
import { useAppSelector } from '@/state/hooks';

import { LuInfo } from 'react-icons/lu';

export interface RoleFormValues {
  name: string;
  description: string;
  permissions: string[];
}

interface RoleFormProps {
  values: RoleFormValues;
  onChange: (values: RoleFormValues) => void;
  onSubmit: (event: FormEvent) => void;
  /** A role Lens ships with: its name and permissions are fixed. */
  isSystem?: boolean;
  submitLabel: string;
  cancelRoute: string;
  isSubmitting: boolean;
}

/** The fields shared by the create and edit role pages. */
const RoleForm = ({
  values,
  onChange,
  onSubmit,
  isSystem,
  submitLabel,
  cancelRoute,
  isSubmitting,
}: RoleFormProps) => {
  const { t } = useI18n();
  const { data: areas } = useFetchPermissionAreasQuery();
  const ownPermissions = useAppSelector((state) => state.auth.user?.permissions);

  const toggle = (permission: string, checked: boolean) => {
    const next = new Set(values.permissions);
    if (checked) next.add(permission);
    else next.delete(permission);
    onChange({ ...values, permissions: [...next] });
  };

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-[720px] flex-col gap-8">
      <SectionCard variant="open" title={t('pages.roles.section.details')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('pages.roles.field.name')}
            placeholder={t('pages.roles.field.namePlaceholder')}
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            readOnly={isSystem}
            required
          />
          <div className="sm:col-span-2">
            <TextArea
              label={t('pages.roles.field.description')}
              rows={4}
              placeholder={t('pages.roles.field.descriptionPlaceholder')}
              value={values.description}
              onChange={(e) => onChange({ ...values, description: e.target.value })}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t('pages.roles.section.permissions')}
        description={t('pages.roles.section.permissionsDescription')}
      >
        <p className="mb-5 flex items-start gap-2 rounded-md bg-(--surface) px-3 py-2.5 type-body text-(--ink)">
          <LuInfo className="mt-0.5 size-4 shrink-0 text-(--muted)" aria-hidden="true" />
          {t(isSystem ? 'pages.roles.permissions.systemNote' : 'pages.roles.permissions.ownNote')}
        </p>
        <PermissionGroups
          mode="edit"
          areas={areas?.data ?? []}
          granted={values.permissions}
          disabled={isSystem}
          editable={ownPermissions ?? []}
          onToggle={toggle}
        />
      </SectionCard>

      <div className="flex justify-end gap-2">
        <Button route={cancelRoute}>{t('pages.roles.cancel')}</Button>
        <Button
          submit
          primary
          isLoading={isSubmitting}
          disabled={isSubmitting || !values.name.trim()}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

export default RoleForm;
