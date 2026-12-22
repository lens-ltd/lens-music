import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import SectionCard from "@/components/layout/SectionCard";
import { LANGUAGES_LIST } from "@/constants/languages.constants";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useCan } from "@/hooks/auth/useCan";
import { useI18n } from "@/i18n/i18n";
import { Track } from "@/types/models/track.types";
import { capitalizeString } from "@/utils/strings.helper";
import { formatDuration } from "./trackForm.helpers";

interface TrackDetailsSummaryProps {
  track?: Track;
}

const TrackDetailsSummary = ({ track }: TrackDetailsSummaryProps) => {
  const { t } = useI18n();
  const can = useCan();

  if (!track) return null;

  const languageName =
    LANGUAGES_LIST.find((language) => language.code === track.primaryLanguage)
      ?.name ?? track.primaryLanguage;

  return (
    <SectionCard title={t("pages.tracks.details.title")}>
      <KeyValueList>
        <KeyValuePair
          keyText="title"
          label={t("pages.tracks.field.title")}
          valueText={track.title}
        />
        <KeyValuePair
          keyText="titleVersion"
          label={t("pages.tracks.field.titleVersion")}
          valueText={track.titleVersion}
        />
        <KeyValuePair
          keyText="isrc"
          label={t("pages.tracks.field.isrc")}
          valueText={track.isrc}
        />
        <KeyValuePair
          keyText="iswc"
          label={t("pages.tracks.field.iswc")}
          valueText={track.iswc}
        />
        <KeyValuePair
          keyText="discNumber"
          label={t("pages.tracks.field.discNumber")}
          valueText={track.discNumber}
        />
        <KeyValuePair
          keyText="trackNumber"
          label={t("pages.tracks.field.trackNumber")}
          valueText={track.trackNumber}
        />
        <KeyValuePair
          keyText="bpm"
          label={t("pages.tracks.field.bpm")}
          valueText={track.bpm}
        />
        <KeyValuePair
          keyText="musicalKey"
          label={t("pages.tracks.field.musicalKey")}
          valueText={track.musicalKey}
        />
        <KeyValuePair
          keyText="parentalAdvisory"
          label={t("pages.tracks.field.parentalAdvisory")}
          valueText={capitalizeString(track.parentalAdvisory)}
        />
        <KeyValuePair
          keyText="primaryLanguage"
          label={t("pages.tracks.field.language")}
          valueText={languageName}
        />
        <KeyValuePair
          keyText="previewStart"
          label={t("pages.tracks.summary.previewStart")}
          valueText={
            track.previewStartMs === null || track.previewStartMs === undefined
              ? undefined
              : formatDuration(track.previewStartMs)
          }
        />
        <KeyValuePair
          keyText="previewDuration"
          label={t("pages.tracks.summary.previewDuration")}
          valueText={
            track.previewDurationMs
              ? t("pages.tracks.summary.seconds", {
                  count: Math.round(track.previewDurationMs / 1000),
                })
              : undefined
          }
        />
        {can(PERMISSIONS.MANAGE_ALL_RELEASES) ? (
          <KeyValuePair
            keyText="soundRecordingType"
            label={t("pages.tracks.admin.soundRecordingType")}
            valueText={capitalizeString(track.soundRecordingType)}
          />
        ) : null}
      </KeyValueList>
    </SectionCard>
  );
};

export default TrackDetailsSummary;
