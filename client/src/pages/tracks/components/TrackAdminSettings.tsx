import Combobox from "@/components/inputs/Combobox";
import { useI18n } from "@/i18n/i18n";
import { SoundRecordingType } from "@/types/models/track.types";
import { capitalizeString } from "@/utils/strings.helper";
import { Control, Controller } from "react-hook-form";
import { LuChevronDown } from "react-icons/lu";
import TrackRightsControllersPanel from "./TrackRightsControllersPanel";
import { FormField, FormValues } from "./trackForm.helpers";

const soundRecordingTypeOptions = Object.values(SoundRecordingType).map(
  (value) => ({
    value,
    label: capitalizeString(value),
  }),
);

type TrackAdminSettingsProps = {
  control: Control<FormValues>;
  trackId: string | undefined;
  onPersistField: (field: FormField, value?: string | boolean) => Promise<void>;
};

/**
 * Delivery fields that only operations staff change. The page renders this for
 * users who manage every release; everyone else keeps the values a track
 * already has.
 */
const TrackAdminSettings = ({
  control,
  trackId,
  onPersistField,
}: TrackAdminSettingsProps) => {
  const { t } = useI18n();

  return (
    <details className="group border-y border-(--line)">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md py-3 outline-none focus-visible:shadow-(--ring-signal) [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block type-card-title text-(--ink)">
            {t("pages.tracks.admin.title")}
          </span>
          <span className="block type-meta">
            {t("pages.tracks.admin.description")}
          </span>
        </span>
        <LuChevronDown
          className="size-4 shrink-0 text-(--muted) transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="flex flex-col gap-8 pt-2 pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            name="soundRecordingType"
            control={control}
            render={({ field }) => (
              <Combobox
                label={t("pages.tracks.admin.soundRecordingType")}
                required
                options={soundRecordingTypeOptions}
                value={String(field.value)}
                onChange={(value) => {
                  field.onChange(value);
                  void onPersistField("soundRecordingType", value);
                }}
              />
            )}
          />
        </div>

        <TrackRightsControllersPanel trackId={trackId} />
      </div>
    </details>
  );
};

export default TrackAdminSettings;
