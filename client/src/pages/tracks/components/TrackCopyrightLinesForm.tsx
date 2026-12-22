import Combobox from "@/components/inputs/Combobox";
import Input from "@/components/inputs/Input";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { getProductionYearOptions } from "@/utils/releases.helper";
import { Control, Controller } from "react-hook-form";
import { FormField, FormValues, SaveState } from "./trackForm.helpers";
import TrackSaveState from "./TrackSaveState";

type TrackCopyrightLinesFormProps = {
  control: Control<FormValues>;
  saveState: SaveState | null;
  onPersistField: (field: FormField, value?: string | boolean) => Promise<void>;
};

const yearOptions = getProductionYearOptions().map((year) => ({
  value: String(year.value),
  label: year.label,
}));

const flagFields = [
  { name: "isBonusTrack", labelKey: "pages.tracks.field.bonusTrack" },
  { name: "isHiddenTrack", labelKey: "pages.tracks.field.hiddenTrack" },
] as const;

/** The © and ℗ lines, and the bonus and hidden track flags. */
const TrackCopyrightLinesForm = ({
  control,
  saveState,
  onPersistField,
}: TrackCopyrightLinesFormProps) => {
  const { t } = useI18n();

  return (
    <SectionCard
      variant="open"
      title={t("pages.tracks.copyright.title")}
      description={t("pages.tracks.copyright.description")}
      action={<TrackSaveState state={saveState} />}
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => event.preventDefault()}
      >
        <Controller
          name="cLineYear"
          control={control}
          render={({ field }) => (
            <Combobox
              label={t("pages.tracks.field.cLineYear")}
              required
              placeholder={t("pages.tracks.field.yearPlaceholder")}
              options={yearOptions}
              value={String(field.value || "")}
              onChange={(value) => {
                field.onChange(value);
                void onPersistField("cLineYear", value);
              }}
            />
          )}
        />
        <Controller
          name="cLineOwner"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.cLineOwner")}
              required
              placeholder={t("pages.tracks.field.cLineOwnerPlaceholder")}
              onBlur={() => void onPersistField("cLineOwner")}
            />
          )}
        />
        <Controller
          name="pLineYear"
          control={control}
          render={({ field }) => (
            <Combobox
              label={t("pages.tracks.field.pLineYear")}
              required
              placeholder={t("pages.tracks.field.yearPlaceholder")}
              options={yearOptions}
              value={String(field.value || "")}
              onChange={(value) => {
                field.onChange(value);
                void onPersistField("pLineYear", value);
              }}
            />
          )}
        />
        <Controller
          name="pLineOwner"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.pLineOwner")}
              required
              placeholder={t("pages.tracks.field.pLineOwnerPlaceholder")}
              onBlur={() => void onPersistField("pLineOwner")}
            />
          )}
        />

        <ul className="flex list-none flex-wrap gap-x-6 gap-y-2 p-0 sm:col-span-2">
          {flagFields.map((flag) => (
            <li key={flag.name}>
              <Controller
                name={flag.name}
                control={control}
                render={({ field }) => (
                  <label className="inline-flex cursor-pointer items-center gap-2 type-body text-(--ink)">
                    <input
                      type="checkbox"
                      checked={Boolean(field.value)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        field.onChange(checked);
                        void onPersistField(flag.name, checked);
                      }}
                      className="size-4 cursor-pointer accent-(--signal)"
                    />
                    {t(flag.labelKey)}
                  </label>
                )}
              />
            </li>
          ))}
        </ul>
      </form>
    </SectionCard>
  );
};

export default TrackCopyrightLinesForm;
