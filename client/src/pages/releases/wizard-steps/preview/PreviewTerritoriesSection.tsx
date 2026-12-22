import DashboardSection from "@/pages/dashboard/components/DashboardSection";
import { COUNTRY_NAME_BY_CODE } from "@/constants/continents.constants";
import { useI18n } from "@/i18n/i18n";
import { ReleaseTerritoryMode } from "@/types/models/release.types";

interface PreviewTerritoriesSectionProps {
  territories: string[];
  /** Absent on releases saved before the scope existed: a list then means "only these". */
  mode?: ReleaseTerritoryMode;
}

/** Where a release is available: worldwide, only in some countries, or everywhere except some. */
const PreviewTerritoriesSection = ({
  territories,
  mode,
}: PreviewTerritoriesSectionProps) => {
  const { t } = useI18n();
  const scope =
    mode ??
    (territories.length > 0
      ? ReleaseTerritoryMode.INCLUDE
      : ReleaseTerritoryMode.WORLDWIDE);
  const names = territories
    .map((code) => COUNTRY_NAME_BY_CODE.get(code.toUpperCase()) ?? code)
    .sort((left, right) => left.localeCompare(right));

  return (
    <DashboardSection title={t("wizard.territories.label")} label="Distribution">
      <p className="type-body text-(--ink)">
        {scope === ReleaseTerritoryMode.WORLDWIDE
          ? t("wizard.territories.worldwide")
          : t(`wizard.territories.mode.${scope}`)}
      </p>
      {scope !== ReleaseTerritoryMode.WORLDWIDE && (
        <ul className="mt-3 flex list-none flex-wrap gap-1.5 p-0">
          {names.map((name) => (
            <li
              key={name}
              className="rounded-md bg-(--surface) px-2.5 py-1 type-meta text-(--ink)"
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
};

export default PreviewTerritoriesSection;
