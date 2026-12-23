import AudioPlayer from "@/components/audio/AudioPlayer";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import type { AudioFile } from "@/types/models/track.types";

type SyncLyricsAudioPanelProps = {
  primaryAudio: AudioFile;
  title: string;
  audioRef: (node: HTMLAudioElement | null) => void;
  currentTime: number;
  currentLineIndex: number;
  syncedLinesCount: number;
  totalLines: number;
};

const SyncLyricsAudioPanel = ({
  primaryAudio,
  title,
  audioRef,
  currentTime,
  currentLineIndex,
  syncedLinesCount,
  totalLines,
}: SyncLyricsAudioPanelProps) => {
  const { t } = useI18n();
  const facts = [
    {
      label: t("pages.lyrics.sync.currentTime"),
      value: `${currentTime.toFixed(2)}s`,
    },
    { label: t("pages.lyrics.sync.activeLine"), value: currentLineIndex + 1 },
    {
      label: t("pages.lyrics.sync.syncedLines"),
      value: `${syncedLinesCount} / ${totalLines}`,
    },
  ];

  return (
    <SectionCard
      title={t("pages.lyrics.sync.audio")}
      description={t("pages.lyrics.sync.audioDescription", {
        type: primaryAudio.fileType,
      })}
    >
      <AudioPlayer
        ready
        trackId={primaryAudio.trackId}
        audioFileId={primaryAudio.id}
        title={title}
        audioRef={audioRef}
      />

      <dl className="mt-4 grid gap-3 rounded-md bg-(--surface) p-4 sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col gap-1">
            <dt className="type-meta">{fact.label}</dt>
            <dd className="type-body text-(--ink)">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
};

export default SyncLyricsAudioPanel;
