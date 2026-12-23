import { useEffect } from "react";
import { useParams } from "react-router-dom";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import { useGetRelease } from "@/hooks/releases/release.hooks";
import { useGetTrack } from "@/hooks/tracks/track.hooks";
import { useI18n } from "@/i18n/i18n";
import { useAppSelector } from "@/state/hooks";
import TrackDetailsSummary from "./components/TrackDetailsSummary";
import TrackRightsSummary from "./components/TrackRightsSummary";
import TrackAudioSummary from "./components/TrackAudioSummary";
import TrackContributorsSummary from "./components/TrackContributorsSummary";
import TrackSplitsPanel from "./components/TrackSplitsPanel";
import TrackLyricsSummary from "./components/TrackLyricsSummary";

const TrackDetailsPage = () => {
  const { t } = useI18n();
  const { id, trackId } = useParams<{ id: string; trackId: string }>();
  const { getTrack } = useGetTrack();
  const { getRelease } = useGetRelease();
  const { track } = useAppSelector((state) => state.track);
  const { release } = useAppSelector((state) => state.release);

  useEffect(() => {
    if (trackId) getTrack({ id: trackId });
    if (id) getRelease({ id });
  }, [getTrack, getRelease, id, trackId]);

  const trackTitle = track?.title || t("pages.tracks.editor.fallbackTitle");

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.releases"), to: "/releases" },
        {
          label: release?.title || t("pages.releaseDetails.fallbackTitle"),
          to: id ? `/releases/${id}/wizard` : undefined,
        },
        { label: trackTitle },
      ]}
    >
      <PageHeader
        title={trackTitle}
        isLoading={!track}
        description={release?.title}
        meta={track?.status ? <StatusBadge status={track.status} /> : undefined}
      />

      <div className="grid w-full gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <TrackDetailsSummary track={track} />
          <TrackRightsSummary track={track} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TrackAudioSummary track={track} />
          {trackId && <TrackContributorsSummary trackId={trackId} />}
          <TrackLyricsSummary track={track} />
          {trackId && <TrackSplitsPanel trackId={trackId} workspaceId={release?.workspaceId} />}
        </div>
      </div>
    </UserLayout>
  );
};

export default TrackDetailsPage;
