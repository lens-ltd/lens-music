import Input from "@/components/inputs/Input";
import SectionCard from "@/components/layout/SectionCard";
import { Control, Controller } from "react-hook-form";
import {
  FormField,
  FormValues,
  parentalAdvisoryOptions,
  SaveState,
} from "./trackForm.helpers";
import { capitalizeString } from "@/utils/strings.helper";
import Combobox from "@/components/inputs/Combobox";
import { LANGUAGES_LIST } from "@/constants/languages.constants";
import { useI18n } from "@/i18n/i18n";
import TrackSaveState from "./TrackSaveState";

type TrackDetailsFormProps = {
  control: Control<FormValues>;
  saveState: SaveState | null;
  /** Stores have the recording, so its code stays. */
  isFixed?: boolean;
  onPersistField: (field: FormField, value?: string | boolean) => Promise<void>;
};

const TrackDetailsForm = ({
  control,
  saveState,
  isFixed,
  onPersistField,
}: TrackDetailsFormProps) => {
  const { t } = useI18n();

  return (
    <SectionCard
      variant="open"
      title={t("pages.tracks.details.title")}
      description={t("pages.tracks.details.description")}
      action={<TrackSaveState state={saveState} />}
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => event.preventDefault()}
      >
        <Controller
          name="title"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.title")}
              required
              placeholder={t("pages.tracks.field.titlePlaceholder")}
              onBlur={() => void onPersistField("title")}
            />
          )}
        />
        <Controller
          name="titleVersion"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.titleVersion")}
              placeholder={t("pages.tracks.field.titleVersionPlaceholder")}
              onBlur={() => void onPersistField("titleVersion")}
            />
          )}
        />
        <Controller
          name="isrc"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.isrc")}
              readOnly={isFixed}
              required
              placeholder="USRC17607839"
              onBlur={() => void onPersistField("isrc")}
            />
          )}
        />
        <Controller
          name="iswc"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.iswc")}
              placeholder="T-345246800-1"
              onBlur={() => void onPersistField("iswc")}
            />
          )}
        />
        <Controller
          name="discNumber"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              readOnly={isFixed}
              label={t("pages.tracks.field.discNumber")}
              required
              type="number"
              min={1}
              onBlur={() => void onPersistField("discNumber")}
            />
          )}
        />
        <Controller
          name="trackNumber"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              readOnly={isFixed}
              label={t("pages.tracks.field.trackNumber")}
              required
              type="number"
              min={1}
              onBlur={() => void onPersistField("trackNumber")}
            />
          )}
        />
        <Controller
          name="bpm"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.bpm")}
              placeholder="120"
              onBlur={() => void onPersistField("bpm")}
            />
          )}
        />
        <Controller
          name="musicalKey"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.musicalKey")}
              placeholder={t("pages.tracks.field.musicalKeyPlaceholder")}
              onBlur={() => void onPersistField("musicalKey")}
            />
          )}
        />
        <Controller
          name="parentalAdvisory"
          control={control}
          render={({ field }) => (
            <Combobox
              label={t("pages.tracks.field.parentalAdvisory")}
              required
              options={parentalAdvisoryOptions.map((option) => ({
                label: capitalizeString(option),
                value: option,
              }))}
              value={String(field.value)}
              onChange={(value) => {
                field.onChange(value);
                void onPersistField("parentalAdvisory", value);
              }}
            />
          )}
        />
        <Controller
          name="primaryLanguage"
          control={control}
          render={({ field }) => (
            <Combobox
              options={LANGUAGES_LIST.map((language) => ({
                label: language.name,
                value: language.code,
              }))}
              placeholder={t("pages.tracks.field.languagePlaceholder")}
              value={String(field.value)}
              label={t("pages.tracks.field.language")}
              required
              onChange={(value) => {
                field.onChange(value);
                void onPersistField("primaryLanguage", value);
              }}
            />
          )}
        />
        <Controller
          name="previewStartMs"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.previewStart")}
              type="number"
              min={0}
              onBlur={() => void onPersistField("previewStartMs")}
            />
          )}
        />
        <Controller
          name="previewDurationMs"
          control={control}
          render={({ field }) => (
            <Input
              {...field}
              label={t("pages.tracks.field.previewDuration")}
              type="number"
              min={0}
              placeholder="30000"
              onBlur={() => void onPersistField("previewDurationMs")}
            />
          )}
        />
      </form>
    </SectionCard>
  );
};

export default TrackDetailsForm;
