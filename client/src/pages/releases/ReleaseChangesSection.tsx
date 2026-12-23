import SectionCard from '@/components/layout/SectionCard';
import { LANGUAGES_LIST } from '@/constants/languages.constants';
import { useI18n } from '@/i18n/i18n';
import { useGetReleaseChangesQuery } from '@/state/api/apiQuerySlice';
import { ReleaseChange } from '@/types/models/release.types';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import { Link } from 'react-router-dom';
import { formatDuration } from './wizard/wizard.helpers';

const DATES = ['releaseDate', 'originalReleaseDate', 'preorderDate'];
const CHOICES = ['type', 'advisory', 'territoryMode'];
const YES_NO = ['instrumental', 'bonus'];

/** What a change would do to a release that stores have, next to what they have now (LIFE-5). */
const ReleaseChangesSection = ({ changeId }: { changeId: string }) => {
  const { t } = useI18n();
  const { data, isLoading, isError } = useGetReleaseChangesQuery(changeId, {
    refetchOnMountOrArgChange: true,
  });
  const live = data?.data.release;
  const all = data?.data.changes ?? [];
  // New words already say that the lyrics changed. Alone, it was the timing.
  const changes = all.filter(
    ({ field, track }) =>
      field !== 'lyricsVersion' ||
      !all.some((other) => other.field === 'lyrics' && other.track === track),
  );

  const show = (
    { field }: ReleaseChange,
    value: ReleaseChange['before'],
    other: ReleaseChange['before'],
  ) => {
    if (value === null) return '—';
    if (Array.isArray(value)) {
      if (field === 'lyrics') return value.join('\n');
      // Of a long list, only what comes and goes matters.
      const only = value.filter((item) => !(other ?? []).includes(item));
      return (
        only.join(', ') ||
        (Array.isArray(other) && other.length !== value.length ? '—' : value.join(', '))
      );
    }
    if (DATES.includes(field)) return formatDate(value, 'D MMM YYYY');
    if (CHOICES.includes(field)) return capitalizeString(value);
    if (YES_NO.includes(field))
      return t(value === 'true' ? 'wizard.review.yes' : 'wizard.review.no');
    if (field === 'language')
      return LANGUAGES_LIST.find(({ code }) => code === value)?.name ?? value;
    if (field === 'previewStart') return formatDuration(Number(value));
    return value;
  };

  return (
    <SectionCard
      title={t('releaseChange.list.title')}
      description={t('releaseChange.list.description')}
      action={
        live && (
          <Link to={`/releases/${live.id}`} className="type-body text-(--signal) link-sweep">
            {t('releaseChange.list.live')}
          </Link>
        )
      }
    >
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('releaseChange.list.loading')}</p>
      ) : isError ? (
        <p className="type-body text-(--muted)">{t('releaseChange.list.error')}</p>
      ) : changes.length === 0 ? (
        <p className="type-body text-(--muted)">{t('releaseChange.list.empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-(--line)">
          {changes.map((change) => (
            <li
              key={`${change.track}-${change.field}`}
              className="grid gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-3"
            >
              <div className="min-w-0">
                <p className="type-body text-(--ink)">{t(`releaseChange.field.${change.field}`)}</p>
                {change.track && (
                  <p className="type-meta [overflow-wrap:anywhere]">{change.track}</p>
                )}
              </div>
              {change.field === 'cover' || change.field === 'lyricsVersion' ? (
                <p className="type-body text-(--ink) sm:col-span-2">
                  {t(`releaseChange.replaced.${change.field}`)}
                </p>
              ) : (
                (['before', 'after'] as const).map((side) => (
                  <div key={side} className="min-w-0">
                    <p className="type-meta">{t(`releaseChange.${side}`)}</p>
                    <p className="whitespace-pre-line type-body text-(--ink) [overflow-wrap:anywhere]">
                      {show(change, change[side], change[side === 'before' ? 'after' : 'before'])}
                    </p>
                  </div>
                ))
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

export default ReleaseChangesSection;
