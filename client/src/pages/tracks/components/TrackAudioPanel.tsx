import AudioPlayer from "@/components/audio/AudioPlayer";
import { AUDIO_ACCEPT } from "@/pages/releases/wizard/wizard.helpers";
import Input from "@/components/inputs/Input";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { ChangeEvent } from "react";
import { Track } from "@/types/models/track.types";
import { formatDuration } from "./trackForm.helpers";
import type { TrackAudioUploadPhase } from "@/hooks/tracks/useTrackAudioUpload";
import TrackUploadProgress from "./TrackUploadProgress";
import Button from "@/components/inputs/Button";

import { LuAlignLeft, LuTrash2 } from 'react-icons/lu';
import { iconButtonDangerClassName } from '@/constants/input.constants';

type TrackAudioPanelProps = {
  track?: Track;
  isUploadingAudio: boolean;
  isDeletingAudio: boolean;
  uploadProgress: number;
  uploadPhase: TrackAudioUploadPhase;
  isUploadComplete: boolean;
  uploadFileName: string;
  onAudioUpload: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onDeleteAudio: (audioFileId: string) => Promise<void>;
  onSyncLyrics?: () => void;
};

const TrackAudioPanel = ({
  track,
  isUploadingAudio,
  isDeletingAudio,
  uploadProgress,
  uploadPhase,
  isUploadComplete,
  uploadFileName,
  onAudioUpload,
  onDeleteAudio,
  onSyncLyrics,
}: TrackAudioPanelProps) => {
  const { t } = useI18n();
  const primaryAudio =
    track?.audioFiles?.find((audioFile) => audioFile.isPrimary) ??
    track?.audioFiles?.[0];

  return (
    <SectionCard
      variant="open"
      title={t("pages.tracks.audio.title")}
      description={track?.revisionOfId ? undefined : t("pages.tracks.audio.description")}
      action={
        primaryAudio && onSyncLyrics ? (
          <Button
            size="sm"
            icon={LuAlignLeft}
            onClick={(event) => {
              event.preventDefault();
              onSyncLyrics();
            }}
          >
            {t("pages.tracks.audio.syncLyrics")}
          </Button>
        ) : undefined
      }
    >
      <KeyValueList>
        <KeyValuePair
          keyText="duration"
          label={t("pages.tracks.audio.duration")}
          valueText={
            track?.durationMs ? formatDuration(track.durationMs) : undefined
          }
        />
        <KeyValuePair
          keyText="status"
          label={t("table.status")}
          valueText={
            track?.status ? <StatusBadge status={track.status} /> : undefined
          }
        />
      </KeyValueList>

      {track?.revisionOfId ? (
        <p className="mt-4 type-body text-(--muted)">
          {t("releaseChange.audioFixed")}
        </p>
      ) : (
        <fieldset className="mt-4 border-none p-0">
          <Input
            type="file"
            required
            label={
              track?.audioFiles?.length
                ? t("pages.tracks.audio.replace")
                : t("pages.tracks.audio.upload")
            }
            accept={AUDIO_ACCEPT}
            onChange={(event) => void onAudioUpload(event)}
            readOnly={isUploadingAudio}
          />
          <TrackUploadProgress
            progress={uploadProgress}
            phase={uploadPhase}
            isUploading={isUploadingAudio}
            isComplete={isUploadComplete}
            fileName={uploadFileName}
          />
          {isDeletingAudio && (
            <p className="mt-2 type-meta">{t("pages.tracks.audio.updating")}</p>
          )}
        </fieldset>
      )}

      {track?.audioFiles?.length ? (
        <ul className="mt-4 flex list-none flex-col gap-2 p-0">
          {track.audioFiles.map((audioFile) => (
            <li
              key={audioFile.id}
              className="flex items-start justify-between gap-3 rounded-md bg-(--surface) p-3"
            >
              <div className="min-w-0 flex-1 space-y-2">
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
              </div>
              {!track.revisionOfId && (
                <button
                  type="button"
                  aria-label={t("pages.tracks.audio.remove", {
                    file: audioFile.fileType,
                  })}
                  className={iconButtonDangerClassName}
                  onClick={(e) => {
                    e.preventDefault();
                    void onDeleteAudio(audioFile.id);
                  }}
                >
                  <LuTrash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 type-body text-(--muted)">
          {t("pages.tracks.audio.empty")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackAudioPanel;
