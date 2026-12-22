import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import { BackButton } from "@/components/layout/PageFooter";
import SectionCard from "@/components/layout/SectionCard";
import { Heading } from "@/components/text/Headings";
import { buttonVariants } from "@/components/ui/button";
import UserLayout from "@/containers/UserLayout";
import { useFetchReleaseContributors } from "@/hooks/releases/release-contributor.hooks";
import { useGetRelease } from "@/hooks/releases/release.hooks";
import { useI18n } from "@/i18n/i18n";
import { useAppSelector } from "@/state/hooks";
import { UUID } from "@/types/common.types";
import { isReleaseEditable } from "@/types/models/release.types";
import { formatDate } from "@/utils/strings.helper";
import PreviewContributorsSection from "./wizard-steps/preview/PreviewContributorsSection";
import PreviewLabelsSection from "./wizard-steps/preview/PreviewLabelsSection";
import PreviewOverviewSection from "./wizard-steps/preview/PreviewOverviewSection";
import PreviewRelatedReleasesSection from "./wizard-steps/preview/PreviewRelatedReleasesSection";
import PreviewStoresSection from "./wizard-steps/preview/PreviewStoresSection";
import PreviewTerritoriesSection from "./wizard-steps/preview/PreviewTerritoriesSection";
import PreviewTracksSection from "./wizard-steps/preview/PreviewTracksSection";

/**
 * Read-only view of one release (CAT-5): what it is, where it stands, and
 * where it is going. Editing happens in the wizard, and only while the
 * release is a draft.
 */
const ReleaseDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: UUID }>();
  const { release } = useAppSelector((state) => state.release);
  const { getRelease, isFetching } = useGetRelease();
  const {
    fetchReleaseContributors,
    data: releaseContributorsData,
    isFetching: areContributorsFetching,
  } = useFetchReleaseContributors();

  useEffect(() => {
    if (id) {
      getRelease({ id });
      fetchReleaseContributors({ releaseId: id });
    }
  }, [id, getRelease, fetchReleaseContributors]);

  // The store may still hold another release until this one arrives.
  const current = release?.id === id ? release : undefined;
  const isNotFound = !id || (!isFetching && !current);
  const editable = isReleaseEditable(current?.status);
  const releaseContributors = releaseContributorsData?.data ?? [];

  return (
    <UserLayout>
      <main className="flex w-full flex-col gap-4">
        <header className="flex w-full flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <Heading isLoading={isFetching && !current}>
              {current?.title || t("pages.releaseDetails.fallbackTitle")}
            </Heading>
            {current && (
              <p className="type-body text-(--muted)">
                {t(
                  editable
                    ? "pages.releaseDetails.description.editable"
                    : "pages.releaseDetails.description.locked",
                )}
              </p>
            )}
          </div>
          {current && editable && (
            <Link
              to={`/releases/${current.id}/wizard`}
              className={buttonVariants({ variant: "primary" })}
            >
              {t("action.continueEditing")}
            </Link>
          )}
        </header>

        {isNotFound ? (
          <SectionCard title={t("pages.releaseDetails.notFound.title")}>
            <p className="type-body text-(--muted)">
              {t("pages.releaseDetails.notFound.body")}
            </p>
          </SectionCard>
        ) : (
          current && (
            <>
              <SectionCard
                title={t("pages.releaseDetails.status")}
                action={<StatusBadge status={current.status} />}
              >
                <KeyValueList className="lg:grid-cols-3">
                  <KeyValuePair
                    keyText="catalogNumber"
                    label={t("pages.releaseDetails.catalogNumber")}
                    valueText={current.catalogNumber}
                  />
                  <KeyValuePair
                    keyText="submittedAt"
                    label={t("pages.releaseDetails.submitted")}
                    valueText={
                      current.submittedAt
                        ? formatDate(current.submittedAt, "D MMM YYYY")
                        : undefined
                    }
                  />
                  <KeyValuePair
                    keyText="lastUpdated"
                    label={t("pages.releaseDetails.lastUpdated")}
                    valueText={
                      current.updatedAt
                        ? formatDate(current.updatedAt, "D MMM YYYY")
                        : undefined
                    }
                  />
                </KeyValueList>
              </SectionCard>

              {current.reviewNotes && (
                <SectionCard title={t("pages.releaseDetails.feedback")}>
                  <p className="type-body whitespace-pre-line rounded-(--radius-control) bg-(--surface) px-4 py-3 text-(--ink)">
                    {current.reviewNotes}
                  </p>
                </SectionCard>
              )}

              <PreviewStoresSection releaseId={current.id} showDeliveryStatus={!editable} />
              <PreviewOverviewSection
                release={current}
                contributors={releaseContributors}
              />
              <PreviewTracksSection
                tracks={current.tracks ?? []}
                releaseId={current.id}
                isLoading={isFetching}
              />
              <PreviewContributorsSection
                releaseId={current.id}
                contributors={releaseContributors}
                isLoading={areContributorsFetching}
              />
              <PreviewTerritoriesSection territories={current.territories ?? []} />
              <PreviewLabelsSection releaseId={current.id} />
              <PreviewRelatedReleasesSection releaseId={current.id} />
            </>
          )
        )}

        <footer className="flex w-full items-center">
          <BackButton route="/releases">{t("action.back")}</BackButton>
        </footer>
      </main>
    </UserLayout>
  );
};

export default ReleaseDetailsPage;
