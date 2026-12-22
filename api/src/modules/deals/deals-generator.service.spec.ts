import { CommercialModelType, UseType } from '../../constants/ddex.constants';
import { ReleaseTerritoryMode } from '../../constants/release.constants';
import {
  buildStandardDeals,
  dealTerritoriesFor,
  DealsGeneratorService,
} from './deals-generator.service';

const release = {
  id: 'r1',
  createdById: 'u1',
  territoryMode: ReleaseTerritoryMode.WORLDWIDE,
  territories: [],
  digitalReleaseDate: '2027-02-01',
};

describe('deals generator', () => {
  it('builds subscription, ad-supported and download deals from the release date', () => {
    const deals = buildStandardDeals(release);
    expect(deals.map((deal) => [deal.commercialModelType, deal.useType])).toEqual([
      [CommercialModelType.SUBSCRIPTION, UseType.ON_DEMAND_STREAM],
      [CommercialModelType.ADVERTISEMENT_SUPPORTED, UseType.ON_DEMAND_STREAM],
      [CommercialModelType.PAY_AS_YOU_GO, UseType.PERMANENT_DOWNLOAD],
    ]);
    for (const deal of deals) {
      expect(deal).toMatchObject({
        releaseId: 'r1',
        startDate: '2027-02-01',
        territories: [],
        excludedTerritories: [],
        isActive: true,
        generated: true,
      });
      expect(deal.storeId).toBeUndefined();
    }
  });

  it('builds nothing until the release has a date', () => {
    expect(buildStandardDeals({ ...release, digitalReleaseDate: null })).toEqual([]);
  });

  it('maps the territory mode to included or excluded countries', () => {
    expect(dealTerritoriesFor({ territoryMode: ReleaseTerritoryMode.WORLDWIDE, territories: ['RW'] }))
      .toEqual({ territories: [], excludedTerritories: [] });
    expect(dealTerritoriesFor({ territoryMode: ReleaseTerritoryMode.INCLUDE, territories: ['rw', 'KE'] }))
      .toEqual({ territories: ['RW', 'KE'], excludedTerritories: [] });
    expect(dealTerritoriesFor({ territoryMode: ReleaseTerritoryMode.EXCLUDE, territories: ['US'] }))
      .toEqual({ territories: [], excludedTerritories: ['US'] });
  });

  const managerWith = (handWritten: number) => {
    const repository = {
      count: jest.fn().mockResolvedValue(handWritten),
      delete: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    return { repository, manager: { getRepository: () => repository } as never };
  };

  it('replaces earlier generated deals', async () => {
    const { repository, manager } = managerWith(0);
    const deals = await new DealsGeneratorService().generate(release as never, manager);
    expect(repository.delete).toHaveBeenCalledWith({ releaseId: 'r1', generated: true });
    expect(deals).toHaveLength(3);
  });

  it('leaves a release with hand-written deals alone', async () => {
    const { repository, manager } = managerWith(2);
    const deals = await new DealsGeneratorService().generate(release as never, manager);
    expect(deals).toEqual([]);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
