import { ContributorRole } from '../../../constants/contributor.constants';
import { ReleaseLabelType } from '../../../constants/release-label.constants';
import { Contributor } from '../../../entities/contributor.entity';
import { Track } from '../../../entities/track.entity';
import { ErnContext } from '../interfaces/ern-context.interface';
import { joinNames } from './ern-xml.helper';

export interface DisplayArtistEntry {
  partyKey: string;
  name: string;
  role: 'MainArtist' | 'FeaturedArtist';
}

interface Credited {
  contributorId: string;
  role: ContributorRole;
  sequenceNumber?: number | null;
  contributor?: Contributor;
}

export const contributorPartyKey = (contributorId: string): string =>
  `contributor:${contributorId}`;
export const labelPartyKey = (labelId: string): string => `label:${labelId}`;
export const namedPartyKey = (name: string): string =>
  `name:${name.trim().toLowerCase()}`;

export const contributorName = (contributor?: Contributor): string =>
  (contributor?.displayName || contributor?.name || '').trim();

const bySequence = (a: Credited, b: Credited): number =>
  (a.sequenceNumber ?? Number.MAX_SAFE_INTEGER) - (b.sequenceNumber ?? Number.MAX_SAFE_INTEGER) ||
  contributorName(a.contributor).localeCompare(contributorName(b.contributor)) ||
  a.contributorId.localeCompare(b.contributorId);

function displayArtistsFrom(credits: Credited[]): DisplayArtistEntry[] {
  const entries: DisplayArtistEntry[] = [];
  const seen = new Set<string>();
  const add = (role: ContributorRole, ddexRole: DisplayArtistEntry['role']) => {
    for (const credit of credits.filter((item) => item.role === role).sort(bySequence)) {
      const name = contributorName(credit.contributor);
      if (!name || seen.has(credit.contributorId)) continue;
      seen.add(credit.contributorId);
      entries.push({ partyKey: contributorPartyKey(credit.contributorId), name, role: ddexRole });
    }
  };
  add(ContributorRole.PRIMARY_ARTIST, 'MainArtist');
  add(ContributorRole.FEATURED_ARTIST, 'FeaturedArtist');
  return entries;
}

const hasMainArtist = (entries: DisplayArtistEntry[]): boolean =>
  entries.some((entry) => entry.role === 'MainArtist');

/** The artists a release is shown under: its own, or failing that its tracks'. */
export function releaseDisplayArtists(ctx: ErnContext): DisplayArtistEntry[] {
  const own = displayArtistsFrom(ctx.releaseContributors);
  if (hasMainArtist(own)) return own;
  const fromTracks = displayArtistsFrom(
    ctx.tracks.flatMap((track) => ctx.trackContributorsMap.get(track.id) ?? []),
  );
  return hasMainArtist(fromTracks) ? fromTracks : own;
}

/** The artists a track is shown under: its own, or failing that the release's. */
export function trackDisplayArtists(ctx: ErnContext, track: Track): DisplayArtistEntry[] {
  const own = displayArtistsFrom(ctx.trackContributorsMap.get(track.id) ?? []);
  if (hasMainArtist(own)) return own;
  const release = releaseDisplayArtists(ctx);
  // Featured artists named on the track still count beside the release's main artists.
  const mainKeys = new Set(release.map((entry) => entry.partyKey));
  return [...release, ...own.filter((entry) => !mainKeys.has(entry.partyKey))];
}

/** "A & B feat. C" */
export function displayArtistName(entries: DisplayArtistEntry[]): string {
  const main = entries.filter((entry) => entry.role === 'MainArtist').map((entry) => entry.name);
  const featured = entries
    .filter((entry) => entry.role === 'FeaturedArtist')
    .map((entry) => entry.name);
  const base = joinNames(main);
  return featured.length > 0 ? `${base} feat. ${joinNames(featured)}` : base;
}

export interface LabelEntry {
  partyKey: string;
  name: string;
  dpid?: string;
}

/**
 * The labels of a release, the primary one first. A release without a label
 * is self-released: its ℗ owner, or its main artist, stands as the label.
 */
export function releaseLabels(ctx: ErnContext): LabelEntry[] {
  const labels = ctx.releaseLabels
    .filter((item) => item.label?.name)
    .sort(
      (a, b) =>
        Number(b.type === ReleaseLabelType.PRIMARY) - Number(a.type === ReleaseLabelType.PRIMARY) ||
        a.label.name.localeCompare(b.label.name),
    )
    .map((item) => ({
      partyKey: labelPartyKey(item.labelId),
      name: item.label.name.trim(),
      dpid: item.label.ddexPartyId?.trim() || undefined,
    }));
  if (labels.length > 0) return labels;

  const name =
    ctx.release.pLine?.owner?.trim() ||
    displayArtistName(releaseDisplayArtists(ctx).filter((entry) => entry.role === 'MainArtist')) ||
    ctx.release.cLine?.owner?.trim();
  return name ? [{ partyKey: namedPartyKey(name), name }] : [];
}
