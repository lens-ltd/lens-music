import { Release } from "@/types/models/release.types";
import { Track } from "@/types/models/track.types";
import { ValidationResult } from "./trackForm.helpers";

type TrackEditorHeaderProps = {
  track?: Track;
  release?: Release;
  validationResult: ValidationResult | null;
};

const TrackEditorHeader = ({
  track,
  release,
}: TrackEditorHeaderProps) => (
  <>
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <section className="space-y-1">
        <p className="text-xs text-(--muted)">
          Track editor
        </p>
        <h1 className="type-h3 font-normal text-(--ink)">
          {track?.title || "Manage track"}
        </h1>
        {release?.title && (
          <p className="type-body text-(--muted)">
            {release.title}
          </p>
        )}
      </section>
    </header>
  </>
);

export default TrackEditorHeader;
