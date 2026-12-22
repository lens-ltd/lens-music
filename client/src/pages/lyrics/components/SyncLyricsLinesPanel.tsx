import Button from "@/components/inputs/Button";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { cn } from "@/lib/utils";
import type { Ref } from "react";
import type { SyncStateLine } from "@/hooks/lyrics/sync-lyrics.hooks";

import { LuRotateCcw } from 'react-icons/lu';

type SyncLyricsLinesPanelProps = {
  lyricsRef: Ref<HTMLDivElement>;
  syncState: SyncStateLine[];
  currentLineIndex: number;
  isPlaying: boolean;
  onSetCurrentLineIndex: (index: number) => void;
  onSync: (index: number) => void;
  onResetLine: (index: number) => void;
  onResetPlayhead: () => void;
};

const SyncLyricsLinesPanel = ({
  lyricsRef,
  syncState,
  currentLineIndex,
  isPlaying,
  onSetCurrentLineIndex,
  onSync,
  onResetLine,
  onResetPlayhead,
}: SyncLyricsLinesPanelProps) => {
  const { t } = useI18n();
  return (
    <SectionCard
      title={t("pages.lyrics.sync.lines")}
      description={t("pages.lyrics.sync.linesDescription")}
      action={
        <Button
          size="sm"
          icon={LuRotateCcw}
          onClick={(event) => {
            event.preventDefault();
            onResetPlayhead();
          }}
        >
          {t("pages.lyrics.sync.resetPlayhead")}
        </Button>
      }
    >
      <div
        ref={lyricsRef}
        className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto"
      >
        {syncState.map((line) => {
          const isActive = line.index === currentLineIndex;
          const isSynced = typeof line.time === "number";

          return (
            <div
              key={line.index}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-md p-3 transition-colors",
                isActive ? "bg-(--signal-soft)" : "bg-(--surface)",
              )}
            >
              <div className="min-w-0 space-y-1">
                <p className="type-meta">
                  {t("pages.lyrics.sync.line", { number: line.index + 1 })}
                </p>
                <p
                  className={cn(
                    "type-body",
                    isSynced ? "text-(--ink)" : "text-(--muted)",
                  )}
                >
                  {line.text || t("pages.lyrics.sync.blankLine")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-16 text-right type-meta">
                  {typeof line.time === "number"
                    ? `${line.time.toFixed(2)}s`
                    : t("pages.lyrics.sync.notSynced")}
                </span>
                <Button
                  size="sm"
                  onClick={(event) => {
                    event.preventDefault();
                    onSetCurrentLineIndex(line.index);
                    onSync(line.index);
                  }}
                  disabled={!isPlaying}
                >
                  {t("pages.lyrics.sync.syncNow")}
                </Button>
                <Button
                  size="sm"
                  styled={false}
                  onClick={(event) => {
                    event.preventDefault();
                    onResetLine(line.index);
                  }}
                >
                  {t("pages.lyrics.sync.clear")}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
};

export default SyncLyricsLinesPanel;
