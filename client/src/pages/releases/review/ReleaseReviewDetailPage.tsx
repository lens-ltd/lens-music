import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useParams } from "react-router-dom";
import Button from "@/components/inputs/Button";
import { BackButton } from "@/components/layout/PageFooter";
import SectionCard from "@/components/layout/SectionCard";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import { useI18n } from "@/i18n/i18n";
import UserLayout from "@/containers/UserLayout";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useGetRelease } from "@/hooks/releases/release.hooks";
import { useFetchReleaseContributors } from "@/hooks/releases/release-contributor.hooks";
import {
  setApproveReleaseModal,
  setRejectReleaseModal,
  setSelectedRelease,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { ReleaseStatus } from "@/types/models/release.types";
import { UUID } from "@/types/common.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import ApproveRelease from "./ApproveRelease";
import RejectRelease from "./RejectRelease";
import PreviewOverviewSection from "../wizard-steps/preview/PreviewOverviewSection";
import PreviewContributorsSection from "../wizard-steps/preview/PreviewContributorsSection";
import PreviewTracksSection from "../wizard-steps/preview/PreviewTracksSection";
import PreviewTerritoriesSection from "../wizard-steps/preview/PreviewTerritoriesSection";
import PreviewLabelsSection from "../wizard-steps/preview/PreviewLabelsSection";
import PreviewRelatedReleasesSection from "../wizard-steps/preview/PreviewRelatedReleasesSection";
import PreviewTerritoryDetailsSection from "../wizard-steps/preview/PreviewTerritoryDetailsSection";
import PreviewStoresSection from "../wizard-steps/preview/PreviewStoresSection";
import PreviewDealsSection from "../wizard-steps/preview/PreviewDealsSection";
import DeliveryBlockersSection from "./DeliveryBlockersSection";
import ReviewAudioSection from "./ReviewAudioSection";
import ReviewChecklistSection from "./ReviewChecklistSection";
import ReviewChecksSection from "./ReviewChecksSection";
import ReviewCover from "./ReviewCover";
import ReleaseChangesSection from "../ReleaseChangesSection";
import ReleaseHistorySection from "../ReleaseHistorySection";
import { useGetReleaseReviewQuery } from "@/state/api/apiQuerySlice";
import {
  useClaimReleaseReviewMutation,
  useReleaseReleaseReviewMutation,
} from "@/state/api/apiMutationSlice";
import { apiErrorMessage } from "@/utils/api-error";

const ReleaseReviewDetailPage = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { id } = useParams<{ id: UUID }>();

  const { user } = useAppSelector((state) => state.auth);
  const permissions = user?.permissions ?? [];
  const canApprove = permissions.includes(PERMISSIONS.APPROVE_RELEASE);
  const canReject = permissions.includes(PERMISSIONS.REJECT_RELEASE);

  const { release, approveReleaseModal, rejectReleaseModal } = useAppSelector(
    (state) => state.release,
  );
  const { getRelease, isFetching } = useGetRelease();
  const {
    fetchReleaseContributors,
    data: releaseContributorsData,
    isFetching: areContributorsFetching,
  } = useFetchReleaseContributors();

  useEffect(() => {
    if (id) {
      fetchReleaseContributors({ releaseId: id });
    }
  }, [id, fetchReleaseContributors]);

  const [checked, setChecked] = useState<string[]>([]);
  const { data: reviewData, refetch: refetchReview } = useGetReleaseReviewQuery(id as string, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const review = reviewData?.data;
  const [claimReview, { isLoading: isClaiming }] = useClaimReleaseReviewMutation();
  const [releaseReview, { isLoading: isReleasing }] = useReleaseReleaseReviewMutation();
  const heldByMe = Boolean(review?.claimedBy && review.claimedBy.id === user?.id);
  const heldByOther = Boolean(review?.claimedBy && !heldByMe);
  const checklistDone = Boolean(review) && (review?.checklist ?? []).every((item) => checked.includes(item));

  const runClaim = async (action: typeof claimReview, failed: string) => {
    if (!id) return;
    try {
      await action(id).unwrap();
    } catch (error) {
      toast.error(apiErrorMessage(error, t(failed)));
    }
    refetchReview();
  };

  // Refetch after either review modal closes so an approve/reject action is reflected.
  useEffect(() => {
    if (id && !approveReleaseModal && !rejectReleaseModal) {
      getRelease({ id });
    }
  }, [id, approveReleaseModal, rejectReleaseModal, getRelease]);

  const releaseContributors = releaseContributorsData?.data ?? [];
  const isNotFound = !id || (!isFetching && release?.id !== id);
  const canReview = release?.status === ReleaseStatus.REVIEW;

  const submitted = release?.submittedAt ?? release?.updatedAt;
  const facts: Array<[string, string | undefined]> = release
    ? [
        [
          t('pages.review.submittedBy'),
          release.createdBy?.name || release.createdBy?.email,
        ],
        [
          t('pages.review.submitted'),
          submitted ? formatDate(submitted, 'D MMM YYYY') : undefined,
        ],
        [t('table.type'), capitalizeString(release.type)],
        [
          t('table.releaseDate'),
          release.digitalReleaseDate
            ? formatDate(release.digitalReleaseDate, 'D MMM YYYY')
            : t('table.notSet'),
        ],
        [t('pages.releaseDetails.catalogNumber'), release.catalogNumber],
        [t('pages.releaseDetails.upc'), release.upc],
      ]
    : [];

  const openModal = (action: typeof setApproveReleaseModal | typeof setRejectReleaseModal) => {
    if (!release) return;
    dispatch(setSelectedRelease(release));
    dispatch(action(true));
  };

  return (
    <UserLayout
      variant="editor"
      breadcrumb={[
        { label: t('nav.review'), to: '/releases/review' },
        { label: release?.title || t('pages.review.title') },
      ]}
      topbarActions={
        canReview && !isNotFound ? (
          <>
            {canReject && (
              <Button
                size="sm"
                disabled={heldByOther}
                onClick={(event) => {
                  event.preventDefault();
                  openModal(setRejectReleaseModal);
                }}
              >
                {t('pages.review.requestChanges')}
              </Button>
            )}
            {canApprove && (
              <Button
                primary
                size="sm"
                disabled={heldByOther || !checklistDone}
                onClick={(event) => {
                  event.preventDefault();
                  openModal(setApproveReleaseModal);
                }}
              >
                {t('pages.review.approve')}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <div className="flex min-h-[calc(100vh-var(--topbar))] flex-col lg:flex-row">
        <div className="min-w-0 flex-1 bg-(--surface-sunken) px-4 py-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4">
            {isNotFound ? (
              <SectionCard title={t('pages.releaseDetails.notFound.title')}>
                <p className="type-body text-(--muted)">
                  {t('pages.releaseDetails.notFound.body')}
                </p>
                <div className="mt-4">
                  <BackButton route="/releases/review">{t('action.back')}</BackButton>
                </div>
              </SectionCard>
            ) : !release ? (
              <div className="h-40 animate-pulse rounded-md bg-(--surface)" aria-busy="true" />
            ) : (
              <>
                <header className="flex items-center gap-4">
                  <ReviewCover release={release} />
                  <div className="min-w-0 flex-1">
                    <h1 className="type-page-title text-(--ink) [overflow-wrap:anywhere]">
                      {release.title}
                    </h1>
                    <p className="mt-0.5 type-body text-(--muted)">
                      {t(release.revisionOfId ? 'releaseChange.queue' : 'pages.review.detailIntro')}
                    </p>
                  </div>
                </header>

                {canReview && review && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--line) bg-(--surface) px-4 py-3">
                    <p className="min-w-0 flex-1 type-body text-(--ink)">
                      {heldByMe
                        ? t('pages.review.claim.mine', { minutes: review.claimMinutes })
                        : heldByOther
                          ? t('pages.review.claim.other', { name: review.claimedBy?.name ?? '' })
                          : t('pages.review.claim.nobody')}
                    </p>
                    {heldByMe ? (
                      <Button
                        size="sm"
                        isLoading={isReleasing}
                        onClick={(event) => {
                          event.preventDefault();
                          runClaim(releaseReview, 'pages.review.claim.releaseFailed');
                        }}
                      >
                        {t('pages.review.claim.release')}
                      </Button>
                    ) : !heldByOther ? (
                      <Button
                        size="sm"
                        isLoading={isClaiming}
                        onClick={(event) => {
                          event.preventDefault();
                          runClaim(claimReview, 'pages.review.claim.failed');
                        }}
                      >
                        {t('pages.review.claim.take')}
                      </Button>
                    ) : null}
                  </div>
                )}

                {release.reviewNotes && (
                  <aside className="rounded-md bg-(--warning-soft) px-4 py-3">
                    <h2 className="type-body text-(--ink)">
                      {t('pages.review.earlierFeedback')}
                    </h2>
                    <p className="mt-0.5 type-meta">
                      {release.reviewedBy?.name || release.reviewedBy?.email || ''}
                      {release.reviewedAt
                        ? ` · ${formatDate(release.reviewedAt, 'D MMM YYYY')}`
                        : ''}
                    </p>
                    {release.reviewReasonCode && (
                      <p className="mt-2 type-body text-(--ink)">
                        {t(`pages.review.reason.${release.reviewReasonCode}`)}
                      </p>
                    )}
                    <p className="mt-2 whitespace-pre-line type-body text-(--ink)">
                      {release.reviewNotes}
                    </p>
                  </aside>
                )}

                {release.revisionOfId && <ReleaseChangesSection changeId={release.id} />}

                {canReview && (
                  <>
                    <DeliveryBlockersSection releaseId={release.id} />
                    <ReviewChecksSection
                      releaseId={release.id}
                      artistsFromElsewhere={review?.artistsFromElsewhere}
                    />
                  </>
                )}

                <ReviewAudioSection tracks={release.tracks ?? []} />

                <PreviewTracksSection
                  tracks={release.tracks ?? []}
                  releaseId={release.id}
                  isLoading={isFetching}
                />
                <PreviewContributorsSection
                  releaseId={release.id}
                  contributors={releaseContributors}
                  isLoading={areContributorsFetching}
                />
                <PreviewOverviewSection
                  release={release}
                  contributors={releaseContributors}
                />
                <PreviewTerritoriesSection
                  territories={release.territories ?? []}
                  mode={release.territoryMode}
                />
                <PreviewDealsSection releaseId={release.id} />
                <PreviewLabelsSection releaseId={release.id} />
                <PreviewRelatedReleasesSection releaseId={release.id} />
                <PreviewTerritoryDetailsSection releaseId={release.id} />
                {canReview && canApprove && review && (
                  <ReviewChecklistSection
                    items={review.checklist}
                    checked={checked}
                    onChange={setChecked}
                    disabled={heldByOther}
                  />
                )}
                <ReleaseHistorySection releaseId={release.id} status={release.status} />
              </>
            )}
          </div>
        </div>

        {release && !isNotFound && (
          <aside
            className="w-full shrink-0 border-(--line) bg-(--paper) px-4 py-6 max-lg:order-first max-lg:border-b sm:px-6 lg:w-80 lg:border-l"
            aria-label={t('pages.releaseDetails.overview')}
          >
            <header className="flex items-center justify-between gap-3">
              <h2 className="type-card-title text-(--ink)">
                {t('pages.releaseDetails.overview')}
              </h2>
              <StatusBadge status={release.status} />
            </header>
            <dl className="mt-4 flex flex-col gap-2.5">
              {facts.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="shrink-0 type-meta">{label}</dt>
                  <dd className="min-w-0 truncate text-right type-body text-(--ink)">
                    {value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
            <section className="mt-6 border-t border-(--line) pt-6">
              <PreviewStoresSection releaseId={release.id} variant="open" />
            </section>
          </aside>
        )}
      </div>
      <ApproveRelease checklist={checked} />
      <RejectRelease reasons={review?.reasons ?? []} />
    </UserLayout>
  );
};

export default ReleaseReviewDetailPage;
