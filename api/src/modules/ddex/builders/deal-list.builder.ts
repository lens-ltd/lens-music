import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import { DeliveryType } from '../../../constants/delivery.constants';
import { CommercialModelType, UseType } from '../../../constants/ddex.constants';
import { Deal } from '../../../entities/deal.entity';
import { normalizeTerritories } from '../helpers/ern-territory.helper';
import {
  COMMERCIAL_MODEL_TO_DDEX,
  dateToDdexDateTime,
  dayBefore,
  formatDdexDate,
  USE_TYPE_TO_DDEX,
} from '../helpers/ern-xml.helper';
import { ErnContext } from '../interfaces/ern-context.interface';

/** A release with a pre-order date before its release date. */
export function hasPreOrder(ctx: ErnContext): boolean {
  const { preorderDate, digitalReleaseDate } = ctx.release;
  return Boolean(
    ctx.type !== DeliveryType.TAKEDOWN &&
      preorderDate &&
      digitalReleaseDate &&
      formatDdexDate(preorderDate) < formatDdexDate(digitalReleaseDate),
  );
}

interface DealPeriod {
  start: string;
  end?: string;
  preOrder?: boolean;
}

/**
 * When a deal runs. A takedown ends every deal on the takedown date; a deal
 * that had not started yet starts and ends that same day.
 */
function periodOf(ctx: ErnContext, deal: Deal): DealPeriod {
  const start = formatDdexDate(deal.startDate);
  const ownEnd = deal.takedownDate || deal.endDate;
  if (ctx.type === DeliveryType.TAKEDOWN && ctx.takedownDate) {
    const end = formatDdexDate(ctx.takedownDate);
    return { start: start > end ? end : start, end };
  }
  return { start, end: ownEnd ? formatDdexDate(ownEnd) : undefined };
}

function territoryElements(terms: XMLBuilder, deal: Deal): void {
  const excluded = (deal.excludedTerritories ?? []).filter(Boolean);
  if (excluded.length > 0 && (deal.territories ?? []).length === 0) {
    for (const code of normalizeTerritories(excluded)) {
      terms.ele('ExcludedTerritoryCode').txt(code);
    }
    return;
  }
  // An empty list is worldwide, as everywhere else in the code.
  for (const code of normalizeTerritories(deal.territories ?? [])) {
    terms.ele('TerritoryCode').txt(code);
  }
}

function buildDeal(parent: XMLBuilder, deal: Deal, period: DealPeriod): void {
  const terms = parent.ele('Deal').ele('DealTerms');
  territoryElements(terms, deal);
  const validity = terms.ele('ValidityPeriod');
  validity.ele('StartDate').txt(period.start);
  if (period.end) validity.ele('EndDate').txt(period.end);
  terms.ele('CommercialModelType').txt(COMMERCIAL_MODEL_TO_DDEX[deal.commercialModelType]);
  terms.ele('UseType').txt(USE_TYPE_TO_DDEX[deal.useType]);
  if (period.preOrder) terms.ele('IsPreOrderDeal').txt('true');
}

const sortDeals = (deals: Deal[]): Deal[] =>
  [...deals].sort(
    (a, b) =>
      a.commercialModelType.localeCompare(b.commercialModelType) ||
      a.useType.localeCompare(b.useType) ||
      formatDdexDate(a.startDate).localeCompare(formatDdexDate(b.startDate)),
  );

/**
 * <DealList>: one <ReleaseDeal> for the main release and one for the track
 * releases, with <DealTerms> holding territory, period, commercial model and
 * use directly. A pre-order becomes a pre-order download deal on the main
 * release and a <ReleaseVisibility> that shows it from the pre-order date.
 */
export function buildDealList(parent: XMLBuilder, ctx: ErnContext): void {
  const deals = sortDeals(ctx.deals);
  if (deals.length === 0) return;
  const list = parent.ele('DealList');
  const preOrder = hasPreOrder(ctx);

  const main = list.ele('ReleaseDeal');
  main.ele('DealReleaseReference').txt(ctx.refs.mainReleaseRef());
  if (preOrder) {
    const releaseDate = formatDdexDate(ctx.release.digitalReleaseDate as string);
    for (const deal of deals) {
      const isDownload =
        deal.commercialModelType === CommercialModelType.PAY_AS_YOU_GO &&
        deal.useType === UseType.PERMANENT_DOWNLOAD;
      if (!isDownload || formatDdexDate(deal.startDate) !== releaseDate) continue;
      buildDeal(main, deal, {
        start: formatDdexDate(ctx.release.preorderDate as string),
        end: dayBefore(releaseDate),
        preOrder: true,
      });
    }
  }
  for (const deal of deals) buildDeal(main, deal, periodOf(ctx, deal));

  if (ctx.tracks.length > 0) {
    const tracks = list.ele('ReleaseDeal');
    for (const track of ctx.tracks) {
      tracks.ele('DealReleaseReference').txt(ctx.refs.trackReleaseRef(track.id));
    }
    for (const deal of deals) buildDeal(tracks, deal, periodOf(ctx, deal));
  }

  if (preOrder) {
    const visibility = list.ele('ReleaseVisibility');
    visibility.ele('VisibilityReference').txt(ctx.refs.visibilityRef());
    visibility
      .ele('ReleaseDisplayStartDateTime')
      .txt(dateToDdexDateTime(ctx.release.preorderDate as string));
  }
}
