import Combobox from '@/components/inputs/Combobox';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { useFetchWorkspaceRosterQuery } from '@/state/api/apiQuerySlice';
import { setActingAs } from '@/state/features/workspaceSlice';
import { useAppDispatch } from '@/state/hooks';

const EVERYONE = 'all';

/**
 * In a label's workspace, narrows Home and Releases to one artist and starts
 * new releases for them. It changes what is shown, never what is allowed.
 */
const ActingAsSelect = () => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const can = useCan();
  const { active, isLabel, actingAs } = useWorkspace();
  const { data } = useFetchWorkspaceRosterQuery(
    { id: active?.id ?? '' },
    { skip: !isLabel || !can(PERMISSIONS.READ_CONTRIBUTOR), refetchOnMountOrArgChange: 60 },
  );
  const artists = (data?.data ?? []).map((artist) => ({
    value: artist.id,
    label: artist.displayName || artist.name,
  }));
  if (!isLabel || (artists.length === 0 && !actingAs)) return null;
  // Keep the chosen one listed while the roster loads.
  if (actingAs && !artists.some((artist) => artist.value === actingAs.id)) {
    artists.unshift({ value: actingAs.id, label: actingAs.name });
  }

  return (
    <Combobox
      label={t('workspaces.actingAs')}
      required
      value={actingAs?.id ?? EVERYONE}
      options={[{ value: EVERYONE, label: t('workspaces.allArtists') }, ...artists]}
      onChange={(value) => {
        const artist = artists.find((item) => item.value === value);
        dispatch(setActingAs(artist ? { id: artist.value, name: artist.label } : undefined));
      }}
    />
  );
};

export default ActingAsSelect;
