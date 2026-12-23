import AudioPlayer from "@/components/audio/AudioPlayer";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { Track } from "@/types/models/track.types";
import { formatDuration } from "./trackForm.helpers";

interface TrackAudioSummaryProps {
  track?: Track;
}

const TrackAudioSummary = ({ track }: TrackAudioSummaryProps) => {
  const { t } = useI18n();

  if (!track) return null;

  const audioFiles = track.audioFiles ?? [];

  return (
    <SectionCard title={t("pages.tracks.audio.title")}>
      {audioFiles.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {audioFiles.map((audioFile) => (
            <li
              key={audioFile.id}
              className="min-w-0 space-y-2 rounded-md bg-(--surface) p-3"
            >
              <p className="type-body text-(--ink)">
                {audioFile.fileType}
                {audioFile.isPrimary ? (
                  <span className="text-(--muted)">
                    {" · "}
                    {t("pages.tracks.audio.primary")}
                  </span>
                ) : null}
              </p>
              <p className="type-meta">
                {formatDuration(audioFile.durationMs)} ·{" "}
                {audioFile.fileSizeBytes
                  ? `${Math.round(audioFile.fileSizeBytes / 1024 / 1024)} MB`
                  : t("pages.tracks.audio.sizeUnknown")}
              </p>
              <AudioPlayer trackId={track.id} audioFileId={audioFile.id} title={track.title} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body text-(--muted)">
          {t("pages.tracks.audio.empty")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackAudioSummary;
