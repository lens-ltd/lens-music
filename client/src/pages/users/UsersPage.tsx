import SearchField from '@/components/table/SearchField';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import PageHeader from '@/components/layout/PageHeader';
import Button from "@/components/inputs/Button";
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import { useUserColumns } from "@/hooks/users/columns.users";
import { useFetchUsers } from "@/hooks/users/users.hooks";
import UserRolesModal from "@/pages/users/UserRolesModal";
import { useAppSelector } from "@/state/hooks";
import { useCallback, useEffect, useState } from 'react';

import { LuMail } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const UsersPage = () => {
  const { t } = useI18n();
  const can = useCan();
  // STATE
  const { usersList, assignUserRoleModal } = useAppSelector(
    (state) => state.user,
  );

  const {
    fetchUsers,
    isFetching,
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
  } = useFetchUsers();

  const [searchKey, setSearchKey] = useState('');
  const search = useCallback(
    (value: string) => {
      setSearchKey(value);
      setPage(0);
    },
    [setPage],
  );

  useEffect(() => {
    if (!assignUserRoleModal) {
      fetchUsers({ page, size, searchKey: searchKey || undefined });
    }
  }, [fetchUsers, page, size, searchKey, assignUserRoleModal]);

  // COLUMNS
  const { userColumns } = useUserColumns();

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.users')}
        description={t('pages.users.description')}
        action={
          can(PERMISSIONS.CREATE_INVITATION) ? (
            <Button primary icon={LuMail} route="/users/invitations/create">
              {t('pages.users.invite')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-4">
        <SearchField value={searchKey} onChange={search} label={t('pages.users.search')} />
        <Table
          data={usersList}
          columns={userColumns}
          isLoading={isFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          noDataMessage={t(searchKey ? 'table.noMatch' : 'pages.users.empty')}
        />
      </div>
      <UserRolesModal />
    </UserLayout>
  );
};

export default UsersPage;
