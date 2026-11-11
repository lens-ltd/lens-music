import Button from "@/components/inputs/Button";
import Table from "@/components/table/Table";
import { Heading } from "@/components/text/Headings";
import UserLayout from "@/containers/UserLayout";
import { useUserColumns } from "@/hooks/users/columns.users";
import { useFetchUsers } from "@/hooks/users/users.hooks";
import AssignUserRole from "@/pages/users/AssignUserRole";
import { useAppSelector } from "@/state/hooks";
import { useEffect } from "react";

import { LuMail } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const UsersPage = () => {
  const { t } = useI18n();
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

  useEffect(() => {
    if (!assignUserRoleModal) {
      fetchUsers({ page, size });
    }
  }, [fetchUsers, page, size, assignUserRoleModal]);

  // COLUMNS
  const { userColumns } = useUserColumns();

  return (
    <UserLayout>
      <main className="w-full flex flex-col gap-4">
        <nav className="w-full flex items-center gap-3 justify-between">
          <div>
            <Heading>{t('nav.users')}</Heading>
            <p className="type-meta mt-1">
              {t('pages.users.description')}
            </p>
          </div>
          <Button primary icon={LuMail} route="/users/invitations/create">
            {t('pages.users.invite')}
          </Button>
        </nav>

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
          noDataMessage={t('pages.users.empty')}
        />
      </main>
      <AssignUserRole />
    </UserLayout>
  );
};

export default UsersPage;
