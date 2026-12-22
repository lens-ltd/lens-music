import { useEffect } from "react";
import DashboardSection from "@/pages/dashboard/components/DashboardSection";
import { useI18n } from "@/i18n/i18n";
import { useLazyFetchReleaseDealsQuery } from "@/state/api/apiQuerySlice";
import { Deal } from "@/types/models/deal.types";
import { capitalizeString, formatDate } from "@/utils/strings.helper";

/**
 * The commercial terms sent to stores, for the review team. Artists never
 * see this: the terms are generated when a release is submitted (WIZ-30).
 */
const PreviewDealsSection = ({ releaseId }: { releaseId: string }) => {
  const { t } = useI18n();
  const [fetchDeals, { data, isFetching }] = useLazyFetchReleaseDealsQuery();

  useEffect(() => {
    if (releaseId) void fetchDeals({ releaseId });
  }, [fetchDeals, releaseId]);

  const deals: (Deal & { generated?: boolean })[] = data?.data ?? [];

  return (
    <DashboardSection title={t("review.deals.title")} label="Distribution">
      {isFetching ? (
        <p className="type-body text-(--muted)">{t("review.deals.loading")}</p>
      ) : deals.length === 0 ? (
        <p className="type-body text-(--muted)">{t("review.deals.empty")}</p>
      ) : (
        <ul className="flex list-none flex-col divide-y divide-(--line) p-0">
          {deals.map((deal) => (
            <li key={deal.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
              <span className="type-body text-(--ink)">
                {capitalizeString(deal.commercialModelType)} · {capitalizeString(deal.useType)}
              </span>
              <span className="type-meta">
                {[
                  deal.territories?.length
                    ? t("wizard.territories.summaryInclude", { count: deal.territories.length })
                    : t("wizard.territories.worldwide"),
                  deal.startDate && t("review.deals.from", { date: formatDate(deal.startDate, "D MMM YYYY") }),
                  deal.generated ? t("review.deals.standard") : t("review.deals.custom"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
};

export default PreviewDealsSection;
