import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import { ContributorRole } from '../../../constants/contributor.constants';
import { CONTRIBUTOR_ROLE_TO_DDEX_MAP } from '../../../constants/ddex.constants';
import { Track } from '../../../entities/track.entity';
import {
  contributorName,
  contributorPartyKey,
  displayArtistName,
  trackDisplayArtists,
} from '../helpers/ern-artists.helper';
import {
  msToIsoDuration,
  PARENTAL_ADVISORY_TO_DDEX,
  SOUND_RECORDING_TYPE_TO_DDEX,
} from '../helpers/ern-xml.helper';
import { ErnContext, ErnFile } from '../interfaces/ern-context.interface';
import { rightsControllerPartyKey } from './party-list.builder';

export const COVER_RESOURCE_KEY = 'cover';

const DISPLAY_ARTIST_ROLES = new Set<ContributorRole>([
  ContributorRole.PRIMARY_ARTIST,
  ContributorRole.FEATURED_ARTIST,
]);

function fileElement(parent: XMLBuilder, file: ErnFile): void {
  const node = parent.ele('File');
  node.ele('URI').txt(file.uri);
  const hash = node.ele('HashSum');
  hash.ele('Algorithm').txt(file.hashAlgorithm);
  hash.ele('DataType').txt('HexBinary');
  hash.ele('HashSumValue').txt(file.hash);
  node.ele('FileSize').txt(String(file.sizeBytes));
}

/** The ℗ line of a track: its own, or the release's. */
function pLineOf(ctx: ErnContext, track: Track): { year: number; owner: string } | undefined {
  if (track.pLineYear && track.pLineOwner) {
    return { year: track.pLineYear, owner: track.pLineOwner };
  }
  const line = ctx.release.pLine;
  return line?.year && line?.owner ? { year: line.year, owner: line.owner } : undefined;
}

function buildSoundRecording(list: XMLBuilder, ctx: ErnContext, track: Track): void {
  const node = list.ele('SoundRecording');
  node.ele('ResourceReference').txt(ctx.refs.resourceRef(track.id));
  node
    .ele('Type')
    .txt(SOUND_RECORDING_TYPE_TO_DDEX[track.soundRecordingType] ?? 'MusicalWorkSoundRecording');

  const edition = node.ele('SoundRecordingEdition');
  edition.ele('ResourceId').ele('ISRC').txt(track.isrc ?? '');
  const pLine = pLineOf(ctx, track);
  if (pLine) {
    const line = edition.ele('PLine');
    line.ele('Year').txt(String(pLine.year));
    line.ele('PLineText').txt(`(P) ${pLine.year} ${pLine.owner}`);
  }
  const file = ctx.audioFiles.get(track.id);
  if (file) {
    const details = edition.ele('TechnicalDetails');
    details.ele('TechnicalResourceDetailsReference').txt(ctx.refs.technicalRef(track.id));
    const delivery = details.ele('DeliveryFile');
    delivery.ele('Type').txt('AudioFile');
    if (file.container) delivery.ele('ContainerFormat').txt(file.container);
    delivery.ele('AudioCodecType').txt(file.codec);
    if (file.channels) delivery.ele('NumberOfChannels').txt(String(file.channels));
    if (file.sampleRateHz) {
      delivery
        .ele('SamplingRate', { UnitOfMeasure: 'kHz' })
        .txt(String(file.sampleRateHz / 1000));
    }
    if (file.bitDepth) delivery.ele('BitsPerSample').txt(String(file.bitDepth));
    fileElement(delivery, file);
  }

  node.ele('DisplayTitleText').txt(
    track.titleVersion ? `${track.title} (${track.titleVersion})` : track.title,
  );
  const title = node.ele('DisplayTitle');
  title.ele('TitleText').txt(track.title);
  if (track.titleVersion) title.ele('SubTitle').txt(track.titleVersion);

  const artists = trackDisplayArtists(ctx, track);
  node.ele('DisplayArtistName').txt(displayArtistName(artists));
  artists.forEach((artist, index) => {
    const display = node.ele('DisplayArtist', { SequenceNumber: String(index + 1) });
    display.ele('ArtistPartyReference').txt(ctx.refs.partyRef(artist.partyKey));
    display.ele('DisplayArtistRole').txt(artist.role);
  });

  // Everyone else credited on the track, one <Contributor> each with all their roles.
  const rolesByContributor = new Map<string, string[]>();
  const credits = [...(ctx.trackContributorsMap.get(track.id) ?? [])].sort(
    (a, b) =>
      (a.sequenceNumber ?? Number.MAX_SAFE_INTEGER) - (b.sequenceNumber ?? Number.MAX_SAFE_INTEGER) ||
      a.contributorId.localeCompare(b.contributorId) ||
      a.role.localeCompare(b.role),
  );
  for (const credit of credits) {
    if (DISPLAY_ARTIST_ROLES.has(credit.role) || !contributorName(credit.contributor)) continue;
    const role = CONTRIBUTOR_ROLE_TO_DDEX_MAP[credit.role];
    if (!role) continue;
    const roles = rolesByContributor.get(credit.contributorId) ?? [];
    if (!roles.includes(role)) roles.push(role);
    rolesByContributor.set(credit.contributorId, roles);
  }
  let sequence = 0;
  for (const [contributorId, roles] of rolesByContributor) {
    sequence += 1;
    const contributor = node.ele('Contributor', { SequenceNumber: String(sequence) });
    contributor
      .ele('ContributorPartyReference')
      .txt(ctx.refs.partyRef(contributorPartyKey(contributorId)));
    for (const role of roles) contributor.ele('Role').txt(role);
  }

  // One line per controller, whatever number of rights they hold.
  const controllers = new Map<string, string | undefined>();
  for (const controller of ctx.trackRightsControllersMap.get(track.id) ?? []) {
    const key = rightsControllerPartyKey(controller);
    if (!controllers.has(key)) controllers.set(key, controller.rightSharePercentage);
  }
  for (const [key, share] of controllers) {
    const controller = node.ele('ResourceRightsController');
    controller.ele('RightsControllerPartyReference').txt(ctx.refs.partyRef(key));
    controller.ele('RightsControlType').txt('RightsController');
    const percentage = share === undefined || share === null ? NaN : Number(share);
    if (Number.isFinite(percentage)) {
      controller.ele('RightSharePercentage').txt(String(percentage));
    } else {
      controller.ele('RightShareUnknown').txt('true');
    }
  }

  node.ele('Duration').txt(msToIsoDuration(track.durationMs ?? 0));
  node.ele('ParentalWarningType').txt(PARENTAL_ADVISORY_TO_DDEX[track.parentalAdvisory]);
  if (track.isInstrumental) node.ele('IsInstrumental').txt('true');
  const language = track.audioLanguage || track.primaryLanguage;
  if (language && !track.isInstrumental) node.ele('LanguageOfPerformance').txt(language);
}

function buildCoverImage(list: XMLBuilder, ctx: ErnContext): void {
  const node = list.ele('Image');
  node.ele('ResourceReference').txt(ctx.refs.resourceRef(COVER_RESOURCE_KEY));
  node.ele('Type').txt('FrontCoverImage');
  node
    .ele('ResourceId')
    .ele('ProprietaryId', { Namespace: `DPID:${ctx.sender.dpid}` })
    .txt(`${ctx.release.upc}_cover`);
  node.ele('ParentalWarningType').txt(PARENTAL_ADVISORY_TO_DDEX[ctx.release.parentalAdvisory]);
  const file = ctx.coverFile;
  if (file) {
    const details = node.ele('TechnicalDetails');
    details.ele('TechnicalResourceDetailsReference').txt(ctx.refs.technicalRef(COVER_RESOURCE_KEY));
    details.ele('ImageCodecType').txt(file.codec);
    if (file.height) details.ele('ImageHeight', { UnitOfMeasure: 'Pixel' }).txt(String(file.height));
    if (file.width) details.ele('ImageWidth', { UnitOfMeasure: 'Pixel' }).txt(String(file.width));
    fileElement(details, file);
  }
}

/**
 * <ResourceList>: one <SoundRecording> per track, then the cover. ERN 4 has no
 * territory wrapper; file names, sizes and hashes are those of the package.
 */
export function buildResourceList(parent: XMLBuilder, ctx: ErnContext): void {
  const list = parent.ele('ResourceList');
  for (const track of ctx.tracks) buildSoundRecording(list, ctx, track);
  buildCoverImage(list, ctx);
}
