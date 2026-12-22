import { useState } from 'react';
import { LuChevronDown } from 'react-icons/lu';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import CoverThumb from '@/components/layout/CoverThumb';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { releaseTypeForTrackCount } from '@/utils/releases.helper';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import { useWizard } from './wizard.context';
import { blockersIn } from './wizard.helpers';

/** What is still missing, each item a link to its field. */
export const MissingList = ({ className }: { className?: string }) => {
  const { issues, focusField } = useWizard();
  const blockers = blockersIn(issues);
  if (blockers.length === 0) return null;
  return (
    <ul className={cn('flex flex-col gap-1.5', className)}>
      {blockers.map((issue) => (
        <li key={`${issue.code}-${issue.field}`}>
          <button
            type="button"
            onClick={() => focusField(issue)}
            className="cursor-pointer text-left type-body text-(--signal) link-sweep"
          >
            {issue.message}
          </button>
        </li>
      ))}
    </ul>
  );
};

/**
 * The release at a glance, above Setup in the right rail: cover, title and
 * artist, status, type, date, and how many of the artist's inputs are in.
 */
const ReleaseOverviewRail = () => {
  const { t } = useI18n();
  const { release, form, readiness } = useWizard();
  const [open, setOpen] = useState(false);

  const artists = (release.mainArtists ?? []).map((artist) => artist.name).join(', ');
  const type = form.type ?? releaseTypeForTrackCount(release.tracks?.length ?? 0);
  const date = form.releaseAsap
    ? readiness?.earliestReleaseDate
    : (form.digitalReleaseDate ?? undefined);
  const progress = readiness?.progress;
  const missing = progress ? progress.total - progress.done : 0;

  const rows: [string, string][] = [
    [t('wizard.overview.type'), capitalizeString(type)],
    [
      t('wizard.overview.releaseDate'),
      date
        ? `${formatDate(date, 'D MMM YYYY')}${form.releaseAsap ? ` (${t('wizard.overview.earliest')})` : ''}`
        : '—',
    ],
  ];

  return (
    <section aria-labelledby="wizard-overview-title">
      <header className="flex items-center justify-between gap-3">
        <h2 id="wizard-overview-title" className="type-card-title text-(--ink)">
          {t('wizard.overview.title')}
        </h2>
        <StatusBadge status={release.status} />
      </header>
      <div className="mt-4 flex items-center gap-3">
        <CoverThumb url={release.coverArtUrl} className="size-14" />
        <div className="min-w-0">
          <p className="truncate type-body text-(--ink)">
            {form.title || t('wizard.untitled')}
          </p>
          <p className="truncate type-meta">{artists || t('wizard.overview.noArtist')}</p>
        </div>
      </div>
      <dl className="mt-4 flex flex-col gap-2.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt className="type-meta">{label}</dt>
            <dd className="min-w-0 truncate text-right type-body text-(--ink)">{value}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4">
          <dt className="type-meta">{t('wizard.overview.ready')}</dt>
          <dd className="type-body text-(--ink)">
            {progress ? (
              missing > 0 ? (
                <button
                  type="button"
                  onClick={() => setOpen((value) => !value)}
                  aria-expanded={open}
                  className="flex cursor-pointer items-center gap-1 text-(--signal)"
                >
                  {t('wizard.overview.progress', { done: progress.done, total: progress.total })}
                  <LuChevronDown
                    className={cn('size-3.5 transition-transform', open && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
              ) : (
                t('wizard.overview.allSet')
              )
            ) : (
              '—'
            )}
          </dd>
        </div>
      </dl>
      {open && <MissingList className="mt-3 rounded-md bg-(--surface-sunken) p-3" />}
    </section>
  );
};

/** Overview in one line, under the top bar on screens with no rail. */
export const ReleaseOverviewLine = () => {
  const { t } = useI18n();
  const { release, form, readiness } = useWizard();
  const progress = readiness?.progress;
  return (
    <div className="flex items-center gap-3 border-b border-(--line) bg-(--paper) px-4 py-2 sm:px-6 lg:hidden">
      <CoverThumb url={release.coverArtUrl} className="size-8" />
      <p className="min-w-0 flex-1 truncate type-body text-(--ink)">
        {form.title || t('wizard.untitled')}
      </p>
      {progress && (
        <p className="shrink-0 type-meta">
          {progress.done === progress.total
            ? t('wizard.overview.allSet')
            : t('wizard.overview.progress', { done: progress.done, total: progress.total })}
        </p>
      )}
    </div>
  );
};

export default ReleaseOverviewRail;
