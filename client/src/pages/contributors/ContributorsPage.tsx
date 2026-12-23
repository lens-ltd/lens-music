import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import PageHeader from '@/components/layout/PageHeader';
import SearchField from '@/components/table/SearchField';
import Button from "@/components/inputs/Button";
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import {
  contributorRowClassName,
  useContributorColumns,
} from "@/hooks/contributors/columns.contributors";
import { useFetchContributors } from "@/hooks/contributors/contributor.hooks";
import { useAppSelector } from "@/state/hooks";
import { useCallback, useEffect, useState } from "react";
import DeleteContributor from "./DeleteContributor";

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ContributorsPage = () => {
  const { t } = useI18n();
  const can = useCan();
  // STATE
  const {
    contributorsList,
    deleteContributorModal,
  } = useAppSelector((state) => state.contributor);

  // FETCH CONTRIBUTORS
  const {
    fetchContributors,
    isFetching,
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
  } = useFetchContributors();

  const [searchKey, setSearchKey] = useState('');
  const search = useCallback(
    (value: string) => {
      setSearchKey(value);
      setPage(0);
    },
    [setPage],
  );

  // FETCH CONTRIBUTORS
  useEffect(() => {
    if (!deleteContributorModal) {
      fetchContributors({ page, size, searchKey: searchKey || undefined });
    }
  }, [
    fetchContributors,
    page,
    size,
    searchKey,
    deleteContributorModal,
  ]);

  // COLUMNS
  const { contributorColumns } = useContributorColumns();

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.contributors')}
        description={t('pages.contributors.description')}
        action={
          can(PERMISSIONS.CREATE_CONTRIBUTOR) ? (
            <Button icon={LuPlus} primary route="/contributors/create">
              {t('pages.contributors.create')}
            </Button>
          ) : undefined
        }
      />
      <div className="flex w-full flex-col gap-4">
        <SearchField value={searchKey} onChange={search} label={t('pages.contributors.search')} />
        <Table
          data={contributorsList}
          columns={contributorColumns}
          isLoading={isFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          rowClassName={contributorRowClassName}
          noDataMessage={t(searchKey ? 'table.noMatch' : 'pages.contributors.empty')}
        />
      </div>
      <DeleteContributor />
    </UserLayout>
  );
};

export default ContributorsPage;
