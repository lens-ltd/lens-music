import Button from "@/components/inputs/Button";
import Table from "@/components/table/Table";
import { Heading } from "@/components/text/Headings";
import UserLayout from "@/containers/UserLayout";
import { useContributorColumns } from "@/hooks/contributors/columns.contributors";
import { useFetchContributors } from "@/hooks/contributors/contributor.hooks";
import { useAppSelector } from "@/state/hooks";
import { useEffect } from "react";
import DeleteContributor from "./DeleteContributor";
import VerifyContributor from "./VerifyContributor";
import RejectContributor from "./RejectContributor";

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ContributorsPage = () => {
  const { t } = useI18n();
  // STATE
  const {
    contributorsList,
    deleteContributorModal,
    verifyContributorModal,
    rejectContributorModal,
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

  // FETCH CONTRIBUTORS
  useEffect(() => {
    if (
      !deleteContributorModal &&
      !verifyContributorModal &&
      !rejectContributorModal
    ) {
      fetchContributors({ page, size });
    }
  }, [
    fetchContributors,
    page,
    size,
    deleteContributorModal,
    verifyContributorModal,
    rejectContributorModal,
  ]);

  // COLUMNS
  const { contributorColumns } = useContributorColumns();

  return (
    <UserLayout>
      <main className="w-full flex flex-col gap-4">
        <nav className="w-full flex items-center gap-3 justify-between">
          <div>
            <Heading>{t('nav.contributors')}</Heading>
            <p className="type-meta mt-1">
              {t('pages.contributors.description')}
            </p>
          </div>
          <Button icon={LuPlus} primary route="/contributors/create">
            {t('pages.contributors.create')}
          </Button>
        </nav>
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
        />
      </main>
      <DeleteContributor />
      <VerifyContributor />
      <RejectContributor />
    </UserLayout>
  );
};

export default ContributorsPage;
