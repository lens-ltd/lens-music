import PageHeader from '@/components/layout/PageHeader';
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import {
  contributorRowClassName,
  useContributorColumns,
} from "@/hooks/contributors/columns.contributors";
import { useFetchContributors } from "@/hooks/contributors/contributor.hooks";
import { useAppSelector } from "@/state/hooks";
import { ContributorVerificationStatus } from "@/types/models/contributor.types";
import { useEffect } from "react";
import VerifyContributor from "./VerifyContributor";
import RejectContributor from "./RejectContributor";
import { useI18n } from '@/i18n/i18n';

const VERIFICATION_QUEUE_STATUSES = [
  ContributorVerificationStatus.PENDING,
  ContributorVerificationStatus.PENDING_VERIFICATION,
].join(",");

const ContributorVerificationQueuePage = () => {
  const { t } = useI18n();
  const { contributorsList, verifyContributorModal, rejectContributorModal } =
    useAppSelector((state) => state.contributor);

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

  useEffect(() => {
    if (!verifyContributorModal && !rejectContributorModal) {
      fetchContributors({
        page,
        size,
        verificationStatus: VERIFICATION_QUEUE_STATUSES,
      });
    }
  }, [
    fetchContributors,
    page,
    size,
    verifyContributorModal,
    rejectContributorModal,
  ]);

  const { contributorColumns } = useContributorColumns();

  return (
    <UserLayout>
      <PageHeader
        title={t('pages.contributors.verification')}
        description={t('pages.contributors.verificationDescription')}
      />
      <div className="flex w-full flex-col gap-4">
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
          noDataMessage={t('pages.contributors.verificationEmpty')}
        />
      </div>
      <VerifyContributor />
      <RejectContributor />
    </UserLayout>
  );
};

export default ContributorVerificationQueuePage;
