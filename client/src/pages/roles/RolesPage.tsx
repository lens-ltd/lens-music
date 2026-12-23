import PageHeader from '@/components/layout/PageHeader';
import Button from "@/components/inputs/Button";
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import { useRoleColumns } from "@/hooks/roles/columns.roles";
import { useFetchRoles } from "@/hooks/roles/roles.hooks";
import DeleteRole from "@/pages/roles/DeleteRole";
import { useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';
import { useCan } from '@/hooks/auth/useCan';
import { PERMISSIONS } from '@/constants/permission.constants';

const RolesPage = () => {
  const { t } = useI18n();
  const can = useCan();
  // STATE
  const { rolesList } = useAppSelector((state) => state.role);

  const {
    fetchRoles,
    isFetching,
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
  } = useFetchRoles();

  const refreshRoles = useCallback(() => {
    fetchRoles({ page, size });
  }, [fetchRoles, page, size]);

  useEffect(() => {
    refreshRoles();
  }, [refreshRoles]);

  // COLUMNS
  const { roleColumns } = useRoleColumns();

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.roles')}
        description={t('pages.roles.description')}
        action={
          can(PERMISSIONS.MANAGE_ROLE) ? (
            <Button icon={LuPlus} primary route="/roles/create">
              {t('pages.roles.create')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-4">

        <Table
          data={rolesList}
          columns={roleColumns}
          isLoading={isFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          noDataMessage={t('pages.roles.empty')}
        />
        <DeleteRole onDeleted={refreshRoles} />
      </div>
    </UserLayout>
  );
};

export default RolesPage;
