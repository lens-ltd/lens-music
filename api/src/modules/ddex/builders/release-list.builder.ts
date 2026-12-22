import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import { mapGenreNameToDdex } from '../../../constants/ddex-genre.constants';
import { RELEASE_TYPE_TO_DDEX_VALUE } from '../../../constants/ddex-release.constants';
import { ReleaseGenreType } from '../../../constants/release.constants';
import {
  displayArtistName,
  releaseDisplayArtists,
  releaseLabels,
} from '../helpers/ern-artists.helper';
import { normalizeTerritoryCode } from '../helpers/ern-territory.helper';
import { formatDdexDate, PARENTAL_ADVISORY_TO_DDEX } from '../helpers/ern-xml.helper';
import { ErnContext } from '../interfaces/ern-context.interface';
import { hasPreOrder } from './deal-list.builder';
import { COVER_RESOURCE_KEY } from './resource-list.builder';

function genreElement(parent: XMLBuilder, ctx: ErnContext): void {
  const named = ctx.genres.filter((item) => item.genre?.name);
  const primary = named.find((item) => item.type === ReleaseGenreType.PRIMARY) ?? named[0];
  const secondary = named.find((item) => item !== primary);
  const node = parent.ele('Genre');
  node.ele('GenreText').txt(primary ? mapGenreNameToDdex(primary.genre.name) : 'Unknown');
  if (secondary) node.ele('SubGenre').txt(mapGenreNameToDdex(secondary.genre.name));
}

function labelReferences(parent: XMLBuilder, ctx: ErnContext): void {
  for (const label of releaseLabels(ctx)) {
    parent.ele('ReleaseLabelReference').txt(ctx.refs.partyRef(label.partyKey));
  }
}

function buildMainRelease(list: XMLBuilder, ctx: ErnContext): void {
  const { release } = ctx;
  const node = list.ele('Release');
  node.ele('ReleaseReference').txt(ctx.refs.mainReleaseRef());
  node.ele('ReleaseType').txt(release.type ? RELEASE_TYPE_TO_DDEX_VALUE[release.type] : 'Album');

  // The schema fixes this order.
  const id = node.ele('ReleaseId');
  if (release.grid) id.ele('GRid').txt(release.grid);
  id.ele('ICPN').txt(release.upc ?? '');
  if (release.catalogNumber) {
    id.ele('CatalogNumber', { Namespace: `DPID:${ctx.sender.dpid}` }).txt(release.catalogNumber);
  }

  // A title or artist name that differs in a country is a repeated element
  // with ApplicableTerritoryCode; there is no per-territory wrapper in ERN 4.
  const titleOverrides = ctx.territoryDetails.filter((detail) => detail.title?.trim());
  const artistOverrides = ctx.territoryDetails.filter((detail) => detail.displayArtistName?.trim());
  const version = release.titleVersion || release.version;
  const fullTitle = (title: string) => (version ? `${title} (${version})` : title);

  node
    .ele('DisplayTitleText', titleOverrides.length > 0 ? { IsDefault: 'true' } : {})
    .txt(fullTitle(release.title));
  for (const detail of titleOverrides) {
    node
      .ele('DisplayTitleText', { ApplicableTerritoryCode: normalizeTerritoryCode(detail.territory) })
      .txt(fullTitle(detail.title as string));
  }
  const title = node.ele('DisplayTitle', titleOverrides.length > 0 ? { IsDefault: 'true' } : {});
  title.ele('TitleText').txt(release.title);
  if (version) title.ele('SubTitle').txt(version);
  for (const detail of titleOverrides) {
    const local = node.ele('DisplayTitle', {
      ApplicableTerritoryCode: normalizeTerritoryCode(detail.territory),
    });
    local.ele('TitleText').txt(detail.title as string);
    if (version) local.ele('SubTitle').txt(version);
  }

  const artists = releaseDisplayArtists(ctx);
  node
    .ele('DisplayArtistName', artistOverrides.length > 0 ? { IsDefault: 'true' } : {})
    .txt(displayArtistName(artists));
  for (const detail of artistOverrides) {
    node
      .ele('DisplayArtistName', {
        ApplicableTerritoryCode: normalizeTerritoryCode(detail.territory),
      })
      .txt(detail.displayArtistName as string);
  }
  artists.forEach((artist, index) => {
    const display = node.ele('DisplayArtist', { SequenceNumber: String(index + 1) });
    display.ele('ArtistPartyReference').txt(ctx.refs.partyRef(artist.partyKey));
    display.ele('DisplayArtistRole').txt(artist.role);
  });

  labelReferences(node, ctx);

  if (release.pLine?.year && release.pLine?.owner) {
    const line = node.ele('PLine');
    line.ele('Year').txt(String(release.pLine.year));
    line.ele('PLineText').txt(`(P) ${release.pLine.year} ${release.pLine.owner}`);
  }
  if (release.cLine?.year && release.cLine?.owner) {
    const line = node.ele('CLine');
    line.ele('Year').txt(String(release.cLine.year));
    line.ele('CLineText').txt(`(C) ${release.cLine.year} ${release.cLine.owner}`);
  }

  genreElement(node, ctx);

  const originalDate = release.originalReleaseDate || release.digitalReleaseDate;
  if (originalDate) node.ele('OriginalReleaseDate').txt(formatDdexDate(originalDate));
  if (hasPreOrder(ctx)) node.ele('ReleaseVisibilityReference').txt(ctx.refs.visibilityRef());
  node.ele('ParentalWarningType').txt(PARENTAL_ADVISORY_TO_DDEX[release.parentalAdvisory]);

  // One group per disc, tracks in order inside it; the cover hangs off the release.
  const group = node.ele('ResourceGroup');
  const discs = [...new Set(ctx.tracks.map((track) => track.discNumber ?? 1))].sort((a, b) => a - b);
  discs.forEach((disc, discIndex) => {
    const discGroup = group.ele('ResourceGroup', { ResourceGroupType: 'Component' });
    discGroup.ele('SequenceNumber').txt(String(discIndex + 1));
    ctx.tracks
      .filter((track) => (track.discNumber ?? 1) === disc)
      .forEach((track, trackIndex) => {
        const item = discGroup.ele('ResourceGroupContentItem');
        item.ele('SequenceNumber').txt(String(trackIndex + 1));
        item.ele('ReleaseResourceReference').txt(ctx.refs.resourceRef(track.id));
        if (track.isBonusTrack) item.ele('IsBonusResource').txt('true');
      });
  });
  group
    .ele('LinkedReleaseResourceReference', { LinkDescription: 'CoverArt' })
    .txt(ctx.refs.resourceRef(COVER_RESOURCE_KEY));

  if (release.keywords?.length) node.ele('Keywords').txt(release.keywords.join(', '));
  if (release.description?.trim()) node.ele('Synopsis').txt(release.description.trim());
  if (release.marketingComment?.trim()) {
    node.ele('MarketingComment').txt(release.marketingComment.trim());
  }
}

/** The slim <TrackRelease> ERN 4 uses in place of a full release per track. */
function buildTrackReleases(list: XMLBuilder, ctx: ErnContext): void {
  for (const track of ctx.tracks) {
    const node = list.ele('TrackRelease');
    node.ele('ReleaseReference').txt(ctx.refs.trackReleaseRef(track.id));
    node
      .ele('ReleaseId')
      .ele('ProprietaryId', { Namespace: `DPID:${ctx.sender.dpid}` })
      .txt(`${ctx.release.upc}_${track.isrc}`);
    node.ele('ReleaseResourceReference').txt(ctx.refs.resourceRef(track.id));
    labelReferences(node, ctx);
    genreElement(node, ctx);
  }
}

/** <ReleaseList>: the main release (R0), then one track release per track. */
export function buildReleaseList(parent: XMLBuilder, ctx: ErnContext): void {
  const list = parent.ele('ReleaseList');
  buildMainRelease(list, ctx);
  buildTrackReleases(list, ctx);
}
