import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import { BackButton } from "@/components/layout/PageFooter";
import SectionCard from "@/components/layout/SectionCard";
import CoverThumb from "@/components/layout/CoverThumb";
import { LuMessageSquareText } from "react-icons/lu";
import { buttonVariants } from "@/components/ui/button";
import { useFollowWorkspace } from '@/hooks/workspaces/useWorkspace';
import UserLayout from "@/containers/UserLayout";
import { useFetchReleaseContributors } from "@/hooks/releases/release-contributor.hooks";
import { useGetRelease } from "@/hooks/releases/release.hooks";
import { useI18n } from "@/i18n/i18n";
import { useAppSelector } from "@/state/hooks";
import { UUID } from "@/types/common.types";
import { isReleaseEditable, isReleaseOnStores } from "@/types/models/release.types";
import { ReleaseContributor } from "@/types/models/releaseContributor.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import PreviewContributorsSection from "./wizard-steps/preview/PreviewContributorsSection";
import PreviewLabelsSection from "./wizard-steps/preview/PreviewLabelsSection";
import PreviewRelatedReleasesSection from "./wizard-steps/preview/PreviewRelatedReleasesSection";
import PreviewStoresSection from "./wizard-steps/preview/PreviewStoresSection";
import PreviewTerritoriesSection from "./wizard-steps/preview/PreviewTerritoriesSection";
import ReleaseChangesSection from "./ReleaseChangesSection";
import StartReleaseChange from "./StartReleaseChange";
import ReleaseHistorySection from "./ReleaseHistorySection";
import PreviewTracksSection from "./wizard-steps/preview/PreviewTracksSection";
import ReleaseDeliveryPanel from "./ReleaseDeliveryPanel";

/**
 * Read-only view of one release (CAT-5): what it is, where it stands, and
 * where it is going. Editing happens in the wizard, and only while the
 * release is a draft.
 */
const ReleaseDetailsPage = () => {
  const { t } = useI18n();
  const can = useCan();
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
  useFollowWorkspace(current?.workspaceId);
  const isNotFound = !id || (!isFetching && !current);
  const editable = isReleaseEditable(current?.status);
  const canChange =
    isReleaseOnStores(current?.status) && can(PERMISSIONS.UPDATE_RELEASE);
  const releaseContributors: ReleaseContributor[] =
    releaseContributorsData?.data ?? [];

  const facts: Array<[string, string | undefined]> = current
    ? [
        [t("table.type"), capitalizeString(current.type)],
        [
          t("table.releaseDate"),
          current.digitalReleaseDate
            ? formatDate(current.digitalReleaseDate, "D MMM YYYY")
            : t("table.notSet"),
        ],
        [t("pages.releaseDetails.catalogNumber"), current.catalogNumber],
        [
          t("pages.releaseDetails.submitted"),
          current.submittedAt
            ? formatDate(current.submittedAt, "D MMM YYYY")
            : undefined,
        ],
        [
          t("pages.releaseDetails.lastUpdated"),
          current.updatedAt ? formatDate(current.updatedAt, "D MMM YYYY") : undefined,
        ],
      ]
    : [];
  const rightsLine = (symbol: string, line?: { year?: number; owner?: string } | null) =>
    line?.year && line?.owner ? `${symbol} ${line.year} ${line.owner}` : undefined;
  const genres = (current?.genres ?? [])
    .map((item) => item.genre?.name)
    .filter(Boolean)
    .join(", ");
  // Only what has been filled in; an empty field is not a fact about the release.
  const details = (
    current
      ? [
          [t("pages.releaseDetails.version"), current.titleVersion],
          [t("pages.releaseDetails.genre"), genres],
          [t("pages.releaseDetails.language"), current.primaryLanguage?.toUpperCase()],
          [
            t("pages.releaseDetails.advisory"),
            capitalizeString(current.parentalAdvisory),
          ],
          [
            t("pages.releaseDetails.originalDate"),
            current.originalReleaseDate
              ? formatDate(current.originalReleaseDate, "D MMM YYYY")
              : undefined,
          ],
          [t("pages.releaseDetails.upc"), current.upc],
          [t("pages.releaseDetails.copyright"), rightsLine("©", current.cLine)],
          [t("pages.releaseDetails.recordingRights"), rightsLine("℗", current.pLine)],
          [t("pages.releaseDetails.descriptionLabel"), current.description],
        ]
      : []
  ).filter((entry): entry is [string, string] => Boolean(entry[1]));

  const mainArtists = releaseContributors
    .filter((item) => item.role === "PRIMARY_ARTIST")
    .map((item) => item.contributor?.displayName || item.contributor?.name)
    .filter(Boolean)
    .join(", ");

  return (
    <UserLayout
      variant="editor"
      breadcrumb={[
        { label: t("nav.releases"), to: "/releases" },
        { label: current?.title || t("pages.releaseDetails.fallbackTitle") },
      ]}
      topbarActions={
        current && editable ? (
          <Link
            to={`/releases/${current.id}/wizard`}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            {t("action.continueEditing")}
          </Link>
        ) : canChange && current ? (
          <StartReleaseChange release={current} />
        ) : undefined
      }
    >
      <div className="flex min-h-[calc(100vh-var(--topbar))] flex-col lg:flex-row">
        <div className="min-w-0 flex-1 bg-(--surface-sunken) px-4 py-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4">
            {isNotFound ? (
              <SectionCard title={t("pages.releaseDetails.notFound.title")}>
                <p className="type-body text-(--muted)">
                  {t("pages.releaseDetails.notFound.body")}
                </p>
                <div className="mt-4">
                  <BackButton route="/releases">{t("action.back")}</BackButton>
                </div>
              </SectionCard>
            ) : !current ? (
              <div className="h-40 animate-pulse rounded-md bg-(--surface)" aria-busy="true" />
            ) : (
              <>
                <header className="flex items-center gap-4">
                  <CoverThumb url={current.coverArtUrl} className="size-20" />
                  <div className="min-w-0">
                    <h1 className="type-page-title text-(--ink) [overflow-wrap:anywhere]">
                      {current.title}
                    </h1>
                    <p className="mt-0.5 type-body text-(--muted)">
                      {mainArtists || t("pages.releaseDetails.noArtist")}
                    </p>
                  </div>
                </header>

                {current.reviewNotes && (
                  <aside className="flex gap-3 rounded-md bg-(--warning-soft) px-4 py-3">
                    <LuMessageSquareText
                      className="mt-0.5 size-4 shrink-0 text-(--ink)"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h2 className="type-body text-(--ink)">
                        {t("pages.releaseDetails.feedback")}
                      </h2>
                      {current.reviewReasonCode && (
                        <p className="mt-1 type-body text-(--ink)">
                          {t(`pages.review.reason.${current.reviewReasonCode}`)}
                        </p>
                      )}
                      <p className="mt-1 whitespace-pre-line type-body text-(--ink)">
                        {current.reviewNotes}
                      </p>
                    </div>
                  </aside>
                )}

                {current.revisionOfId && <ReleaseChangesSection changeId={current.id} />}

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
                <SectionCard title={t("pages.releaseDetails.details")}>
                  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {details.map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="type-meta">{label}</dt>
                        <dd className="type-body text-(--ink) [overflow-wrap:anywhere]">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </SectionCard>
                <PreviewTerritoriesSection
                  territories={current.territories ?? []}
                  mode={current.territoryMode}
                />
                <PreviewLabelsSection releaseId={current.id} />
                <PreviewRelatedReleasesSection releaseId={current.id} />
                <ReleaseHistorySection releaseId={current.id} status={current.status} />
              </>
            )}
          </div>
        </div>

        {current && (
          <aside
            className="w-full shrink-0 border-t border-(--line) bg-(--paper) px-4 py-6 max-lg:order-first max-lg:border-t-0 max-lg:border-b sm:px-6 lg:w-80 lg:border-t-0 lg:border-l"
            aria-label={t("pages.releaseDetails.overview")}
          >
            <section>
              <header className="flex items-center justify-between gap-3">
                <h2 className="type-card-title text-(--ink)">
                  {t("pages.releaseDetails.overview")}
                </h2>
                <StatusBadge status={current.status} />
              </header>
              <p className="mt-2 type-meta">
                {t(
                  editable
                    ? "pages.releaseDetails.description.editable"
                    : isReleaseOnStores(current.status)
                      ? "pages.releaseDetails.description.onStores"
                      : "pages.releaseDetails.description.locked",
                )}
              </p>
              <dl className="mt-4 flex flex-col gap-2.5">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4">
                    <dt className="type-meta">{label}</dt>
                    <dd className="min-w-0 truncate text-right type-body text-(--ink)">
                      {value || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="mt-6 border-t border-(--line) pt-6">
              {editable ? (
                <PreviewStoresSection releaseId={current.id} variant="open" />
              ) : (
                <ReleaseDeliveryPanel
                  releaseId={current.id}
                  title={current.title}
                  onChanged={() => getRelease({ id: current.id })}
                />
              )}
            </section>
          </aside>
        )}
      </div>
    </UserLayout>
  );
};

export default ReleaseDetailsPage;
