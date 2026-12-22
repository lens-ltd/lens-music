import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import SectionCard from "@/components/layout/SectionCard";
import { useI18n } from "@/i18n/i18n";
import { Track } from "@/types/models/track.types";

interface TrackRightsSummaryProps {
  track?: Track;
}

const TrackRightsSummary = ({ track }: TrackRightsSummaryProps) => {
  const { t } = useI18n();

  if (!track) return null;

  const line = (year?: number | null, owner?: string | null) =>
    [year, owner].filter(Boolean).join(" ") || undefined;
  const yesNo = (value?: boolean) =>
    value ? t("pages.tracks.summary.yes") : t("pages.tracks.summary.no");

  return (
    <SectionCard title={t("pages.tracks.copyright.title")}>
      <KeyValueList>
        <KeyValuePair
          keyText="cLine"
          label={t("pages.tracks.summary.cLine")}
          valueText={line(track.cLineYear, track.cLineOwner)}
        />
        <KeyValuePair
          keyText="pLine"
          label={t("pages.tracks.summary.pLine")}
          valueText={line(track.pLineYear, track.pLineOwner)}
        />
        <KeyValuePair
          keyText="isBonusTrack"
          label={t("pages.tracks.field.bonusTrack")}
          valueText={yesNo(track.isBonusTrack)}
        />
        <KeyValuePair
          keyText="isHiddenTrack"
          label={t("pages.tracks.field.hiddenTrack")}
          valueText={yesNo(track.isHiddenTrack)}
        />
      </KeyValueList>
    </SectionCard>
  );
};

export default TrackRightsSummary;
