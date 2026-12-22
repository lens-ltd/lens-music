import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { Track } from "@/types/models/track.types";
import { formatTrackLyricsLabel, sortTrackLyricsByNewest } from "./trackLyrics.helpers";

interface TrackLyricsSummaryProps {
  track?: Track;
}

const TrackLyricsSummary = ({ track }: TrackLyricsSummaryProps) => {
  const { t } = useI18n();

  if (!track) return null;

  const lyrics = track.lyrics ?? [];

  return (
    <SectionCard title={t("pages.tracks.lyrics.title")}>
      {lyrics.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {sortTrackLyricsByNewest(lyrics).map((lyric) => (
            <li
              key={lyric.id}
              className="rounded-md bg-(--surface) p-3 type-body text-(--ink)"
            >
              {formatTrackLyricsLabel(lyric)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body text-(--muted)">
          {t("pages.tracks.lyrics.none")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackLyricsSummary;
