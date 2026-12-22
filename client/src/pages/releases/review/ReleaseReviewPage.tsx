import PageHeader from '@/components/layout/PageHeader';
import Table from "@/components/table/Table";
import UserLayout from "@/containers/UserLayout";
import { useReviewReleaseColumns } from "@/hooks/releases/columns.reviewReleases";
import { useFetchReleaseReviewQueue } from "@/hooks/releases/release-review.hooks";
import { RootState } from "@/state/store";
import { useEffect } from "react";
import { useSelector } from "react-redux";
import ApproveRelease from "./ApproveRelease";
import RejectRelease from "./RejectRelease";

const ReleaseReviewPage = () => {
  const { releasesList, approveReleaseModal, rejectReleaseModal } = useSelector(
    (state: RootState) => state.release,
  );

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

  // Refetch when neither review modal is open (i.e. after an action completes).
  useEffect(() => {
    if (!approveReleaseModal && !rejectReleaseModal) {
      fetchReleaseReviewQueue({ size, page });
    }
  }, [
    fetchReleaseReviewQueue,
    size,
    page,
    approveReleaseModal,
    rejectReleaseModal,
  ]);

  const { reviewReleaseColumns } = useReviewReleaseColumns();

  return (
    <UserLayout>
      <PageHeader
        title="Release review"
        description="Releases submitted for review. Approve to advance them, or request changes with feedback."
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
          />
        </section>
      </div>
      <ApproveRelease />
      <RejectRelease />
    </UserLayout>
  );
};

export default ReleaseReviewPage;
