import Button from "@/components/inputs/Button";
import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import {
  formatSyncLabel,
  languageOptions,
  useSyncLyricsPage,
  useSyncLyricsPlayback,
} from "@/hooks/lyrics/sync-lyrics.hooks";
import { useI18n } from "@/i18n/i18n";
import { useNavigate } from "react-router-dom";
import DeleteLyrics from "./DeleteLyrics";
import LyricsGuidelines from "./LyricsGuidelines";
import SyncLyricsAudioPanel from "./components/SyncLyricsAudioPanel";
import SyncLyricsEmptyState from "./components/SyncLyricsEmptyState";
import SyncLyricsFooter from "./components/SyncLyricsFooter";
import SyncLyricsLinesPanel from "./components/SyncLyricsLinesPanel";
import SyncLyricsSidebar from "./components/SyncLyricsSidebar";

import { LuPlus } from 'react-icons/lu';

const SyncLyrics = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const playback = useSyncLyricsPlayback();
  const page = useSyncLyricsPage({
    syncState: playback.syncState,
    hydrateSyncState: playback.hydrateSyncState,
    clearSyncState: playback.clearSyncState,
  });

  const lyricsCrumb = { label: t("nav.lyrics"), to: "/lyrics" };

  if (!page.trackId) {
    return (
      <UserLayout breadcrumb={[lyricsCrumb, { label: t("breadcrumb.sync") }]}>
        <PageHeader title={t("pages.lyrics.sync.title")} />
        <SyncLyricsEmptyState
          description={t("pages.lyrics.sync.noTrack")}
          actionLabel={t("common.goBack")}
          onAction={() => navigate(-1)}
        />
      </UserLayout>
    );
  }

  const trackEditorRoute = page.track?.releaseId
    ? `/releases/${page.track.releaseId}/manage-tracks/${page.trackId}`
    : undefined;

  return (
    <UserLayout
      breadcrumb={[
        lyricsCrumb,
        {
          label: page.track?.title || t("pages.lyrics.sync.title"),
          to: trackEditorRoute,
        },
        { label: t("breadcrumb.sync") },
      ]}
    >
      <PageHeader
        title={page.track?.title || t("pages.lyrics.sync.title")}
        description={t("pages.lyrics.sync.description")}
        action={
          <Button icon={LuPlus} route={`/lyrics/create?trackId=${page.trackId}`}>
            {t("pages.lyrics.sync.newVersion")}
          </Button>
        }
      />
      <div className="flex w-full flex-col gap-4">
        {!page.primaryAudio ? (
          <SyncLyricsEmptyState
            description={t("pages.lyrics.sync.noAudio")}
            actionLabel={t("pages.lyrics.sync.backToTrack")}
            actionRoute={trackEditorRoute}
            onAction={trackEditorRoute ? undefined : () => navigate(-1)}
          />
        ) : (
          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_360px]">
            <div className="flex min-w-0 flex-col gap-4">
              <SyncLyricsAudioPanel
                primaryAudio={page.primaryAudio}
                title={page.track?.title ?? ""}
                audioRef={playback.audioRef}
                currentTime={playback.currentTime}
                currentLineIndex={playback.currentLineIndex}
                syncedLinesCount={
                  playback.syncState.filter(
                    (line) => typeof line.time === "number",
                  ).length
                }
                totalLines={playback.syncState.length}
              />

              <SyncLyricsLinesPanel
                lyricsRef={playback.lyricsRef}
                syncState={playback.syncState}
                currentLineIndex={playback.currentLineIndex}
                isPlaying={playback.isPlaying}
                onSetCurrentLineIndex={playback.setCurrentLineIndex}
                onSync={playback.handleSync}
                onResetLine={playback.handleResetLine}
                onResetPlayhead={playback.resetPlayhead}
              />
            </div>

            <SyncLyricsSidebar
              lyricsRecords={page.lyricsRecords}
              selectedLyricsId={page.selectedLyricsId}
              onSelectLyrics={page.handleSelectLyrics}
              onDeleteLyrics={page.openDeleteModal}
              languageOptions={languageOptions}
              editorLanguage={page.editorLanguage}
              onChangeLanguage={page.setEditorLanguage}
              plainTextLyrics={playback.plainTextLyrics}
              onChangePlainTextLyrics={playback.setPlainTextLyrics}
              onEditorKeyDown={playback.handleEditorKeyDown}
              onOpenGuidelines={page.openGuidelinesModal}
              formatSyncLabel={formatSyncLabel}
              syncState={playback.syncState}
            />
          </section>
        )}

        <SyncLyricsFooter
          isBusy={page.isBusy}
          canSave={Boolean(page.primaryAudio)}
          onBack={() => {
            if (page?.track?.releaseId) {
              navigate(
                `/releases/${page?.track?.releaseId}/manage-tracks/${page?.track?.id}`,
              );
            } else {
              navigate(-1);
            }
          }}
          onSave={() => void page.handleSave()}
        />
      </div>

      <LyricsGuidelines />
      <DeleteLyrics />
    </UserLayout>
  );
};

export default SyncLyrics;
