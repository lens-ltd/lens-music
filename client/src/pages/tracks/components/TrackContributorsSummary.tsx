import { useEffect } from "react";
import { SkeletonLoader } from "@/components/inputs/Loader";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { useFetchTrackContributors } from "@/hooks/tracks/track-contributor.hooks";
import { TrackContributor } from "@/types/models/track.types";
import { capitalizeString } from "@/utils/strings.helper";
import { getContributorCreditName } from "@/utils/contributorCredit.helper";

interface TrackContributorsSummaryProps {
  trackId: string;
}

const TrackContributorsSummary = ({
  trackId,
}: TrackContributorsSummaryProps) => {
  const { t } = useI18n();
  const { fetchTrackContributors, data, isFetching } =
    useFetchTrackContributors();

  useEffect(() => {
    if (trackId) {
      fetchTrackContributors({ trackId });
    }
  }, [fetchTrackContributors, trackId]);

  const contributors: TrackContributor[] = data?.data ?? [];

  return (
    <SectionCard title={t("pages.tracks.contributors.title")}>
      {isFetching ? (
        <SkeletonLoader type="text" width="12rem" />
      ) : contributors.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {contributors.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md bg-(--surface) px-3 py-2.5"
            >
              <span className="type-body text-(--ink)">
                {getContributorCreditName(entry.contributor, entry.role)}
              </span>
              <span className="type-meta">{capitalizeString(entry.role)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body text-(--muted)">
          {t("pages.tracks.contributors.none")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackContributorsSummary;
