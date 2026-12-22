import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { CommercialModelType, UseType } from '../../constants/ddex.constants';
import { ReleaseTerritoryMode } from '../../constants/release.constants';
import { Deal } from '../../entities/deal.entity';
import { Release } from '../../entities/release.entity';

/** The three ways a store may offer a release, as one deal each. */
export const STANDARD_DEAL_TERMS: ReadonlyArray<{
  commercialModelType: CommercialModelType;
  useType: UseType;
}> = [
  {
    commercialModelType: CommercialModelType.SUBSCRIPTION,
    useType: UseType.ON_DEMAND_STREAM,
  },
  {
    commercialModelType: CommercialModelType.ADVERTISEMENT_SUPPORTED,
    useType: UseType.ON_DEMAND_STREAM,
  },
  {
    commercialModelType: CommercialModelType.PAY_AS_YOU_GO,
    useType: UseType.PERMANENT_DOWNLOAD,
  },
];

/**
 * Where a release's deals apply, from its territory setting. An empty
 * `territories` list means worldwide, as everywhere else in the code.
 */
export function dealTerritoriesFor(release: {
  territoryMode?: ReleaseTerritoryMode;
  territories?: string[] | null;
}): { territories: string[]; excludedTerritories: string[] } {
  const listed = (release.territories ?? []).map((code) => code.toUpperCase());
  switch (release.territoryMode) {
    case ReleaseTerritoryMode.INCLUDE:
      return { territories: listed, excludedTerritories: [] };
    case ReleaseTerritoryMode.EXCLUDE:
      return { territories: [], excludedTerritories: listed };
    default:
      return { territories: [], excludedTerritories: [] };
  }
}

/** The generated deals a release should have, as plain values. */
export function buildStandardDeals(release: {
  id: string;
  territoryMode?: ReleaseTerritoryMode;
  territories?: string[] | null;
  digitalReleaseDate?: string | null;
  preorderDate?: string | null;
}): Array<Partial<Deal>> {
  if (!release.digitalReleaseDate) return [];
  const scope = dealTerritoriesFor(release);
  return STANDARD_DEAL_TERMS.map((terms) => ({
    releaseId: release.id,
    ...terms,
    ...scope,
    startDate: release.digitalReleaseDate as string,
    preorderDate: release.preorderDate ?? undefined,
    isActive: true,
    generated: true,
  }));
}

/**
 * Artists never fill in deals (WIZ-30). The standard three are generated from
 * the release's date and territories: subscription streaming, ad-supported
 * streaming and download, for every store. They are replaced whenever those
 * settings change. A release that has deals an admin wrote by hand keeps them
 * and gets no generated ones.
 */
@Injectable()
export class DealsGeneratorService {
  async generate(release: Release, manager: EntityManager): Promise<Deal[]> {
    const dealRepository = manager.getRepository(Deal);
    const handWritten = await dealRepository.count({
      where: { releaseId: release.id, generated: false, isActive: true },
    });
    await dealRepository.delete({ releaseId: release.id, generated: true });
    if (handWritten > 0) return [];

    const deals = buildStandardDeals(release);
    if (deals.length === 0) return [];
    return dealRepository.save(
      deals.map((deal) =>
        dealRepository.create({ ...deal, createdById: release.createdById }),
      ),
    );
  }
}
