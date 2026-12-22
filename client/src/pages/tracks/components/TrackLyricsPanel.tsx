import Button from "@/components/inputs/Button";
import SectionCard from "@/components/layout/SectionCard";
import { iconButtonDangerClassName } from "@/constants/input.constants";
import { useI18n } from "@/i18n/i18n";
import { Lyrics } from "@/types/models/lyrics.types";
import { LuTrash2 } from "react-icons/lu";
import { formatTrackLyricsLabel, sortTrackLyricsByNewest } from "./trackLyrics.helpers";

type TrackLyricsPanelProps = {
  lyrics: Lyrics[];
  isDeleting: boolean;
  onOpenSync: (lyricsId: string) => void;
  onDelete: (lyrics: Lyrics) => void;
};

const TrackLyricsPanel = ({
  lyrics,
  isDeleting,
  onOpenSync,
  onDelete,
}: TrackLyricsPanelProps) => {
  const { t } = useI18n();

  return (
    <SectionCard
      variant="open"
      title={t("pages.tracks.lyrics.title")}
      description={t("pages.tracks.lyrics.description")}
    >
      {lyrics.length ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {sortTrackLyricsByNewest(lyrics).map((lyric) => {
            const label = formatTrackLyricsLabel(lyric);
            return (
              <li
                key={lyric.id}
                className="flex items-center justify-between gap-3 rounded-md bg-(--surface) p-3"
              >
                <p className="min-w-0 type-body text-(--ink)">{label}</p>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    styled={false}
                    onClick={(event) => {
                      event.preventDefault();
                      onOpenSync(lyric.id);
                    }}
                  >
                    {t("pages.tracks.lyrics.open")}
                  </Button>
                  <button
                    type="button"
                    aria-label={t("pages.tracks.lyrics.remove", { name: label })}
                    className={iconButtonDangerClassName}
                    disabled={isDeleting}
                    onClick={(event) => {
                      event.preventDefault();
                      onDelete(lyric);
                    }}
                  >
                    <LuTrash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="type-body text-(--muted)">
          {t("pages.tracks.lyrics.empty")}
        </p>
      )}
    </SectionCard>
  );
};

export default TrackLyricsPanel;
