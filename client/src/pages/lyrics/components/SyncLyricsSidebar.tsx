import Button from "@/components/inputs/Button";
import Combobox from "@/components/inputs/Combobox";
import SectionCard from "@/components/layout/SectionCard";
import type { SyncStateLine } from "@/hooks/lyrics/sync-lyrics.hooks";
import { useI18n } from "@/i18n/i18n";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Lyrics } from "@/types/models/lyrics.types";

import { LuBook, LuTrash2 } from 'react-icons/lu';

type SyncLyricsSidebarProps = {
  lyricsRecords: Lyrics[];
  selectedLyricsId: string;
  onSelectLyrics: (value: string) => void;
  onDeleteLyrics: () => void;
  languageOptions: Array<{ label: string; value: string }>;
  editorLanguage: string;
  onChangeLanguage: (value: string) => void;
  plainTextLyrics: string;
  onChangePlainTextLyrics: (value: string) => void;
  onEditorKeyDown: (event: ReactKeyboardEvent<HTMLTextAreaElement>) => void;
  onOpenGuidelines: () => void;
  formatSyncLabel: (lyrics: Lyrics) => string;
  syncState: SyncStateLine[];
};

const SyncLyricsSidebar = ({
  lyricsRecords,
  selectedLyricsId,
  onSelectLyrics,
  onDeleteLyrics,
  languageOptions,
  editorLanguage,
  onChangeLanguage,
  plainTextLyrics,
  onChangePlainTextLyrics,
  onEditorKeyDown,
  onOpenGuidelines,
  formatSyncLabel,
  syncState,
}: SyncLyricsSidebarProps) => {
  const { t } = useI18n();
  return (
    <aside className="flex flex-col gap-4">
      <SectionCard
        title={t("pages.lyrics.sync.version")}
        description={t("pages.lyrics.sync.versionDescription")}
      >
        <div className="flex flex-col gap-4">
          <Combobox
            label={t("pages.lyrics.sync.versionLabel")}
            required
            options={lyricsRecords.map((lyrics) => ({
              label: formatSyncLabel(lyrics),
              value: lyrics.id,
            }))}
            value={selectedLyricsId}
            onChange={onSelectLyrics}
            readOnly={lyricsRecords.length === 0}
          />
          <Combobox
            label={t("pages.lyrics.language")}
            required
            options={languageOptions}
            value={editorLanguage}
            onChange={onChangeLanguage}
            placeholder={t("pages.lyrics.languagePlaceholder")}
          />
          {lyricsRecords.length > 0 && selectedLyricsId ? (
            <Button
              styled={false}
              icon={LuTrash2}
              className="self-start text-(--danger) hover:text-(--danger)"
              onClick={(event) => {
                event.preventDefault();
                onDeleteLyrics();
              }}
            >
              {t("pages.lyrics.sync.delete")}
            </Button>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title={t("pages.lyrics.sync.editor")}
        description={t("pages.lyrics.sync.editorDescription")}
        action={
          <Button
            size="sm"
            styled={false}
            icon={LuBook}
            onClick={(event) => {
              event.preventDefault();
              onOpenGuidelines();
            }}
          >
            {t("pages.lyrics.guidelines")}
          </Button>
        }
      >
        <textarea
          value={plainTextLyrics}
          onChange={(event) => onChangePlainTextLyrics(event.target.value)}
          onKeyDown={onEditorKeyDown}
          rows={18}
          aria-label={t("pages.lyrics.sync.editor")}
          className="field-chrome h-auto py-2"
          placeholder={t("pages.lyrics.contentPlaceholder")}
        />

        <p className="mt-3 type-meta">
          {t(
            syncState.length === 1
              ? "pages.lyrics.sync.lineCount"
              : "pages.lyrics.sync.lineCountPlural",
            { count: syncState.length },
          )}
        </p>
      </SectionCard>
    </aside>
  );
};

export default SyncLyricsSidebar;
