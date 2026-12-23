import { useI18n } from '@/i18n/i18n';
import PageHeader from '@/components/layout/PageHeader';
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import { useReviewReleaseColumns } from "@/hooks/releases/columns.reviewReleases";
import { useFetchReleaseReviewQueue } from "@/hooks/releases/release-review.hooks";
import { RootState } from "@/state/store";
import { useEffect } from "react";
import { useSelector } from "react-redux";

const ReleaseReviewPage = () => {
  const { t } = useI18n();
  const { releasesList } = useSelector((state: RootState) => state.release);

  const {
    fetchReleaseReviewQueue,
    isFetching,
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
  } = useFetchReleaseReviewQueue();

  useEffect(() => {
    fetchReleaseReviewQueue({ size, page });
  }, [fetchReleaseReviewQueue, size, page]);

  const { reviewReleaseColumns } = useReviewReleaseColumns();

  return (
    <UserLayout>
      <PageHeader
        title={t('pages.review.title')}
        description={t('pages.review.description')}
      />
      <div className="flex w-full flex-col gap-4">
        <section className="w-full flex flex-col gap-2">
          <Table
            columns={reviewReleaseColumns}
            data={releasesList}
            page={page}
            size={size}
            totalCount={totalCount}
            totalPages={totalPages}
            setPage={setPage}
            setSize={setSize}
            isLoading={isFetching}
            noDataMessage={t('dashboard.reviewQueue.empty')}
          />
        </section>
      </div>
    </UserLayout>
  );
};

export default ReleaseReviewPage;
