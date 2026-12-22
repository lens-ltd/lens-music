import { createHash } from 'crypto';
import { DeliveryType } from '../../constants/delivery.constants';
import { Deal } from '../../entities/deal.entity';
import { ErnReleaseData } from '../ddex/ddex-ern-generator.service';
import { primaryAudioFile } from './packaging/ddex-package.builder';

const sorted = <T>(items: T[], key: (item: T) => string): T[] =>
  [...items].sort((a, b) => key(a).localeCompare(key(b)));

/**
 * A hash of everything a delivery says about a release: its metadata, its
 * credits, its deals and the checksums of its files. Two deliveries with the
 * same hash would send the same thing.
 */
export function deliveryContentHash(data: ErnReleaseData, deals: Deal[]): string {
  const { release } = data;
  const content = {
    release: [
      release.title,
      release.titleVersion ?? release.version ?? null,
      release.type,
      release.upc ?? null,
      release.grid ?? null,
      release.catalogNumber ?? null,
      release.primaryLanguage ?? null,
      release.metadataLanguage ?? null,
      release.parentalAdvisory,
      release.pLine ?? null,
      release.cLine ?? null,
      release.originalReleaseDate ?? null,
      release.digitalReleaseDate ?? null,
      release.preorderDate ?? null,
      release.territoryMode,
      [...(release.territories ?? [])].sort(),
      release.coverArtChecksumSha256 ?? release.coverArtUrl ?? null,
      release.description ?? null,
      release.keywords ?? null,
      release.marketingComment ?? null,
    ],
    tracks: data.tracks.map((track) => {
      const audio = primaryAudioFile(track.audioFiles);
      return [
        track.discNumber,
        track.trackNumber,
        track.title,
        track.titleVersion ?? null,
        track.isrc ?? null,
        track.durationMs,
        track.parentalAdvisory,
        track.audioLanguage ?? track.primaryLanguage ?? null,
        track.isInstrumental,
        track.isBonusTrack,
        track.pLineYear ?? null,
        track.pLineOwner ?? null,
        audio?.checksumSha256 ?? audio?.storagePath ?? null,
        sorted(data.trackContributorsMap.get(track.id) ?? [], (item) =>
          `${item.contributorId}:${item.role}`,
        ).map((item) => [
          item.contributorId,
          item.role,
          item.sequenceNumber ?? null,
          item.contributor?.displayName ?? item.contributor?.name ?? null,
        ]),
        sorted(data.trackRightsControllersMap.get(track.id) ?? [], (item) =>
          `${item.controllerName}:${item.rightType}`,
        ).map((item) => [item.controllerName, item.rightType, item.rightSharePercentage ?? null]),
      ];
    }),
    releaseContributors: sorted(data.releaseContributors, (item) =>
      `${item.contributorId}:${item.role}`,
    ).map((item) => [
      item.contributorId,
      item.role,
      item.sequenceNumber ?? null,
      item.contributor?.displayName ?? item.contributor?.name ?? null,
    ]),
    labels: sorted(data.releaseLabels, (item) => item.labelId).map((item) => [
      item.labelId,
      item.type,
      item.label?.name ?? null,
    ]),
    genres: sorted(data.genres, (item) => `${item.type}:${item.genreId}`).map((item) => [
      item.type,
      item.genre?.name ?? item.genreId,
    ]),
    territoryDetails: sorted(data.territoryDetails, (item) => item.territory).map((item) => [
      item.territory,
      item.title ?? null,
      item.displayArtistName ?? null,
    ]),
    deals: sorted(deals, (deal) => `${deal.commercialModelType}:${deal.useType}:${deal.startDate}`).map(
      (deal) => [
        deal.commercialModelType,
        deal.useType,
        [...(deal.territories ?? [])].sort(),
        [...(deal.excludedTerritories ?? [])].sort(),
        String(deal.startDate).slice(0, 10),
        deal.endDate ? String(deal.endDate).slice(0, 10) : null,
        deal.takedownDate ? String(deal.takedownDate).slice(0, 10) : null,
      ],
    ),
  };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/**
 * The idempotency key of a delivery: the release, the partner, the kind of
 * delivery, the stores it covers and what it would say. Sending the same
 * thing to the same place twice finds the first delivery instead of making a
 * second.
 */
export function deliveryIdempotencyKey(input: {
  releaseId: string;
  partnerId: string;
  type: DeliveryType;
  storeIds: string[];
  contentHash: string;
  /** Sets one takedown apart from an earlier one of the same release. */
  nonce?: string;
}): string {
  return createHash('sha256')
    .update(
      [
        input.releaseId,
        input.partnerId,
        input.type,
        [...input.storeIds].sort().join(','),
        input.contentHash,
        input.nonce ?? '',
      ].join('|'),
    )
    .digest('hex');
}
