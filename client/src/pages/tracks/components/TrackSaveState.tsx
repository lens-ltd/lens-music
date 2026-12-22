import { useI18n } from "@/i18n/i18n";
import { SaveState } from "./trackForm.helpers";

/** The quiet "Saving / Saved" note beside a section that saves field by field. */
const TrackSaveState = ({ state }: { state: SaveState | null }) => {
  const { t } = useI18n();
  if (!state || state === "idle") return null;
  return (
    <p
      className={
        state === "failed" ? "type-meta text-(--danger)" : "type-meta"
      }
      aria-live="polite"
    >
      {t(`pages.tracks.save.${state}`)}
    </p>
  );
};

export default TrackSaveState;
