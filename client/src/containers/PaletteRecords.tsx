import { CommandGroup, CommandItem } from '@/components/ui/command';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useI18n } from '@/i18n/i18n';
import {
  useFetchContributorsQuery,
  useFetchLabelsQuery,
  useFetchReleasesQuery,
  useFetchTrackCatalogueQuery,
  useFetchUsersQuery,
} from '@/state/api/apiQuerySlice';
import { CatalogueTrack } from '@/types/models/catalogueTrack.types';

const SHOWN = 5;

interface Found {
  id: string;
  title: string;
  /** Tells records with the same name apart. */
  hint?: string | null;
  to: string;
}

interface Named {
  id: string;
  name?: string;
  displayName?: string;
  email?: string;
}

/** Releases, tracks, people and labels that match what is typed, asked of the API (CAT-4). */
const PaletteRecords = ({ search, onSelect }: { search: string; onSelect: (to: string) => void }) => {
  const { t } = useI18n();
  const can = useCan();
  const query = { page: 0, size: SHOWN, searchKey: search };
  const releases = useFetchReleasesQuery(query, { skip: !can(PERMISSIONS.READ_RELEASE) });
  const tracks = useFetchTrackCatalogueQuery(query, { skip: !can(PERMISSIONS.READ_TRACK) });
  const contributors = useFetchContributorsQuery(query, { skip: !can(PERMISSIONS.READ_CONTRIBUTOR) });
  const labels = useFetchLabelsQuery(query, { skip: !can(PERMISSIONS.READ_LABEL) });
  const users = useFetchUsersQuery(query, { skip: !can(PERMISSIONS.READ_USER) });

  // All at once, so the first result is the same whichever list answers first.
  if ([releases, tracks, contributors, labels, users].some(({ isFetching }) => isFetching)) {
    return (
      <CommandItem disabled value={search}>
        <span className="text-(--muted)">{t('palette.searching')}</span>
      </CommandItem>
    );
  }

  const groups: Array<{ heading: string; found: Found[] }> = [
    {
      heading: t('nav.releases'),
      found: (releases.currentData?.data?.rows ?? []).map(
        (release: { id: string; title: string; mainArtist?: string | null }) => ({
          id: release.id,
          title: release.title || t('pages.lyrics.untitled'),
          hint: release.mainArtist,
          to: `/releases/${release.id}`,
        }),
      ),
    },
    {
      heading: t('nav.tracks'),
      found: (tracks.currentData?.data.rows ?? []).map((track: CatalogueTrack) => ({
        id: track.id,
        title: track.title,
        hint: track.release.title,
        to: `/releases/${track.release.id}/tracks/${track.id}`,
      })),
    },
    {
      heading: t('nav.contributors'),
      found: (contributors.currentData?.data?.rows ?? []).map((person: Named) => ({
        id: person.id,
        title: person.displayName || person.name || '',
        to: `/contributors/${person.id}`,
      })),
    },
    {
      heading: t('nav.labels'),
      found: (labels.currentData?.data?.rows ?? []).map((label: Named) => ({
        id: label.id,
        title: label.name ?? '',
        to: `/labels?search=${encodeURIComponent(label.name ?? '')}`,
      })),
    },
    {
      heading: t('nav.users'),
      found: (users.currentData?.data?.rows ?? []).map((user: Named) => ({
        id: user.id,
        title: user.name || user.email || '',
        hint: user.name ? user.email : undefined,
        to: `/users/${user.id}`,
      })),
    },
  ];

  return groups
    .filter(({ found }) => found.length > 0)
    .map(({ heading, found }) => (
      <CommandGroup key={heading} heading={heading}>
        {found.map(({ id, title, hint, to }) => (
          // The API has matched it already, maybe on a code that is not shown,
          // so the search goes into the value and the list keeps it.
          <CommandItem key={id} value={`${search} ${id}`} onSelect={() => onSelect(to)}>
            <span className="min-w-0 truncate">{title}</span>
            {hint && <span className="min-w-0 truncate type-meta">{hint}</span>}
          </CommandItem>
        ))}
      </CommandGroup>
    ));
};

export default PaletteRecords;
