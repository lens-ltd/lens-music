import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuTriangleAlert } from 'react-icons/lu';
import { toast } from 'sonner';
import Combobox from '@/components/inputs/Combobox';
import DatePicker from '@/components/inputs/DatePicker';
import Select from '@/components/inputs/Select';
import SectionCard from '@/components/layout/SectionCard';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { LANGUAGES_LIST } from '@/constants/languages.constants';
import { useI18n } from '@/i18n/i18n';
import {
  useCreateBulkTrackContributorsMutation,
  useDeleteTrackContributorMutation,
  useUpdateTrackMutation,
} from '@/state/api/apiMutationSlice';
import {
  useLazyFetchContributorsQuery,
  useLazyFetchGenresQuery,
} from '@/state/api/apiQuerySlice';
import { Genre } from '@/types/models/genre.types';
import {
  ReleaseParentalAdvisory,
  ReleaseType,
} from '@/types/models/release.types';
import { ContributorRole } from '@/types/models/releaseContributor.types';
import { Track } from '@/types/models/track.types';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { releaseTypeForTrackCount } from '@/utils/releases.helper';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import { pickedDate } from '../wizard/ReleaseSetupRail';
import { useWizard } from '../wizard/wizard.context';
import { formatDuration, primaryAudioOf } from '../wizard/wizard.helpers';
import WizardStepFooter from '../wizard/WizardStepFooter';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import PeoplePicker, { Person } from './components/PeoplePicker';

const WRITING_ROLES: string[] = [
  ContributorRole.SONGWRITER,
  ContributorRole.COMPOSER,
  ContributorRole.LYRICIST,
];

const Field = ({
  label,
  field,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  field: string;
  htmlFor?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <div data-field={field} className={className}>
    <label htmlFor={htmlFor} className="field-label">
      {label}
    </label>
    {children}
    {hint && <p className="field-help">{hint}</p>}
  </div>
);

/** One track: its title, whether it is explicit, and who wrote it. */
const TrackRow = ({
  track,
  index,
  people,
  mainArtists,
  onPersonCreated,
}: {
  track: Track;
  index: number;
  people: Person[];
  mainArtists: Person[];
  onPersonCreated: (person: Person) => void;
}) => {
  const { t } = useI18n();
  const { release, refresh } = useWizard();
  const [title, setTitle] = useState(track.title ?? '');
  const [busy, setBusy] = useState(false);
  const [updateTrack] = useUpdateTrackMutation();
  const [addCredit] = useCreateBulkTrackContributorsMutation();
  const [removeCredit] = useDeleteTrackContributorMutation();

  const credits = (track.trackContributors ?? []).filter((credit) =>
    WRITING_ROLES.includes(credit.role),
  );
  const writers = useMemo(() => {
    const byId = new Map<string, Person>();
    for (const credit of credits) {
      byId.set(credit.contributorId, {
        id: credit.contributorId,
        name: credit.contributor?.displayName || credit.contributor?.name || '',
      });
    }
    return Array.from(byId.values());
  }, [credits]);

  const run = async (work: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    try {
      await work();
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, failure));
    } finally {
      setBusy(false);
    }
  };

  const addWriters = (who: Person[]) =>
    run(
      () =>
        Promise.all(
          who
            .filter((person) => !writers.some((writer) => writer.id === person.id))
            .map((person) =>
              addCredit({
                trackId: track.id,
                contributorId: person.id,
                roles: [ContributorRole.SONGWRITER],
              }).unwrap(),
            ),
        ),
      t('wizard.tracks.writerFailed'),
    );

  const removeWriter = (person: Person) =>
    run(
      () =>
        Promise.all(
          credits
            .filter((credit) => credit.contributorId === person.id)
            .map((credit) => removeCredit({ id: credit.id }).unwrap()),
        ),
      t('wizard.tracks.writerFailed'),
    );

  const saveTitle = () => {
    const next = title.trim();
    if (!next || next === track.title) {
      if (!next) setTitle(track.title ?? '');
      return;
    }
    void run(
      () => updateTrack({ id: track.id, body: { title: next } }).unwrap(),
      t('wizard.tracks.saveFailed'),
    );
  };

  const explicit = track.parentalAdvisory === ReleaseParentalAdvisory.EXPLICIT;

  return (
    <li className="flex gap-3 py-4 first:pt-0">
      <span className="mt-2 w-5 shrink-0 text-right type-meta tabular-nums">{index + 1}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-48 flex-1" data-field={`tracks.${track.id}.title`}>
            <Input
              aria-label={t('wizard.tracks.titleOf', { number: index + 1 })}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={saveTitle}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </div>
          <span className="shrink-0 type-meta tabular-nums">
            {formatDuration(primaryAudioOf(track)?.durationMs)}
          </span>
          <label className="flex shrink-0 cursor-pointer items-center gap-2 type-body text-(--ink)">
            {t('wizard.tracks.explicit')}
            <Switch
              checked={explicit}
              disabled={busy}
              onCheckedChange={(on) =>
                void run(
                  () =>
                    updateTrack({
                      id: track.id,
                      body: {
                        parentalAdvisory: on
                          ? ReleaseParentalAdvisory.EXPLICIT
                          : ReleaseParentalAdvisory.NOT_EXPLICIT,
                      },
                    }).unwrap(),
                  t('wizard.tracks.saveFailed'),
                )
              }
              aria-label={t('wizard.tracks.explicitOf', { track: track.title })}
            />
          </label>
        </div>

        <div data-field={`tracks.${track.id}.writers`}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
            <span className="type-meta text-(--ink)">{t('wizard.tracks.writtenBy')}</span>
            <span className="flex items-center gap-3">
              {writers.length === 0 && mainArtists.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void addWriters(mainArtists)}
                  className="cursor-pointer type-meta text-(--signal) link-sweep"
                >
                  {t('wizard.tracks.byMainArtist')}
                </button>
              )}
              <Link
                to={`/releases/${release.id}/manage-tracks/${track.id}`}
                className="type-meta text-(--signal) link-sweep"
              >
                {t('wizard.tracks.more')}
                <span className="sr-only"> {track.title}</span>
              </Link>
            </span>
          </div>
          <PeoplePicker
            people={people}
            selected={writers}
            disabled={busy}
            ariaLabel={t('wizard.tracks.writerOf', { track: track.title })}
            placeholder={t('wizard.tracks.addWriter')}
            onAdd={(person) => void addWriters([person])}
            onRemove={(person) => void removeWriter(person)}
            onCreated={onPersonCreated}
          />
        </div>
      </div>
    </li>
  );
};

/**
 * Step 2: what only the artist knows. Six inputs for the release and, for
 * each track, its title and who wrote it. Everything else has a default in
 * Setup (WIZ-36).
 */
const DetailsStep = () => {
  const { t } = useI18n();
  const { release, form, save, readiness, issues, refresh } = useWizard();
  const activeWorkspaceId = useWorkspace().active?.id;
  const [people, setPeople] = useState<Person[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [fetchContributors] = useLazyFetchContributorsQuery();
  const [fetchGenres] = useLazyFetchGenresQuery();
  const [addCredit] = useCreateBulkTrackContributorsMutation();
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    // The first ones to offer; the picker searches the server for the rest.
    void fetchContributors({ size: 100, page: 0 })
      .unwrap()
      .then((response) =>
        setPeople(
          (response?.data?.rows ?? []).map(
            (row: { id: string; name?: string; displayName?: string }) => ({
              id: row.id,
              name: row.displayName || row.name || '',
            }),
          ),
        ),
      )
      .catch(() => undefined);
    void fetchGenres({})
      .unwrap()
      .then((response) => setGenres(response?.data ?? []))
      .catch(() => undefined);
    // Opening a release can switch to its workspace, whose people these are.
  }, [activeWorkspaceId, fetchContributors, fetchGenres]);

  const tracks = release.tracks ?? [];
  const known = useMemo(() => {
    const byId = new Map(people.map((person) => [person.id, person]));
    for (const artist of release.mainArtists ?? []) {
      if (!byId.has(artist.contributorId)) {
        byId.set(artist.contributorId, { id: artist.contributorId, name: artist.name });
      }
    }
    return byId;
  }, [people, release.mainArtists]);
  const allPeople = useMemo(() => Array.from(known.values()), [known]);
  const mainArtists = form.mainArtistIds
    .map((id) => known.get(id))
    .filter((person): person is Person => Boolean(person));

  const impliedType = releaseTypeForTrackCount(tracks.length);
  const dateWarning = issues.find((issue) => issue.code === 'releaseDate.soon');
  const earliest = readiness?.earliestReleaseDate;
  const tracksWithoutWriter = tracks.filter(
    (track) =>
      !(track.trackContributors ?? []).some((credit) => WRITING_ROLES.includes(credit.role)),
  );

  const creditMainArtistEverywhere = async () => {
    setApplying(true);
    try {
      await Promise.all(
        tracksWithoutWriter.flatMap((track) =>
          mainArtists.map((artist) =>
            addCredit({
              trackId: track.id,
              contributorId: artist.id,
              roles: [ContributorRole.SONGWRITER],
            }).unwrap(),
          ),
        ),
      );
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.tracks.writerFailed')));
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <SectionCard variant="open" title={t('wizard.details.release')}>
        <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
          <Field label={t('wizard.details.title')} field="title" htmlFor="wizard-title">
            <Input
              id="wizard-title"
              value={form.title}
              onChange={(event) => save({ title: event.target.value })}
              autoComplete="off"
            />
          </Field>

          <Field label={t('wizard.details.mainArtist')} field="mainArtist">
            <PeoplePicker
              people={allPeople}
              selected={mainArtists}
              ariaLabel={t('wizard.details.mainArtist')}
              placeholder={
                mainArtists.length > 0
                  ? t('wizard.details.addArtist')
                  : t('wizard.details.chooseArtist')
              }
              onAdd={(person) => save({ mainArtistIds: [...form.mainArtistIds, person.id] })}
              onRemove={(person) =>
                save({ mainArtistIds: form.mainArtistIds.filter((id) => id !== person.id) })
              }
              onCreated={(person) => setPeople((current) => [...current, person])}
            />
          </Field>

          <Field label={t('wizard.details.genre')} field="genre">
            <Combobox
              ariaLabel={t('wizard.details.genre')}
              placeholder={t('wizard.details.chooseGenre')}
              value={form.primaryGenreId ?? ''}
              options={genres.map((genre) => ({
                label: genre.name,
                value: genre.id,
                hint: genre.parent?.name,
              }))}
              onChange={(value) => save({ primaryGenreId: value || null })}
            />
          </Field>

          <Field
            label={t('wizard.details.language')}
            field="language"
            hint={t('wizard.details.languageHint')}
          >
            <Combobox
              ariaLabel={t('wizard.details.language')}
              placeholder={t('wizard.details.chooseLanguage')}
              value={form.primaryLanguage ?? ''}
              options={LANGUAGES_LIST.map((language) => ({
                label: language.name,
                value: language.code,
              }))}
              onChange={(value) => save({ primaryLanguage: value || null })}
            />
          </Field>

          <Field
            label={t('wizard.details.type')}
            field="type"
            hint={
              form.type && form.type !== impliedType
                ? t('wizard.details.typeHint', {
                    count: tracks.length,
                    type: capitalizeString(impliedType),
                  })
                : undefined
            }
          >
            <Select
              value={form.type ?? impliedType}
              options={Object.values(ReleaseType).map((type) => ({
                label: capitalizeString(type),
                value: type,
              }))}
              onChange={(value) => save({ type: value as ReleaseType })}
            />
          </Field>

          <fieldset data-field="releaseDate" className="sm:col-span-2">
            <legend className="field-label">{t('wizard.details.releaseDate')}</legend>
            <div className="flex flex-col gap-2">
              {!release.revisionOfId && (
                <label className="flex cursor-pointer items-center gap-2 type-body text-(--ink)">
                  <input
                    type="radio"
                    name="release-date"
                    className="size-4 accent-(--signal)"
                    checked={form.releaseAsap}
                    onChange={() => save({ releaseAsap: true })}
                  />
                  {t('wizard.details.asap')}
                  {earliest && (
                    <span className="type-meta">
                      {t('wizard.details.asapHint', { date: formatDate(earliest, 'D MMM YYYY') })}
                    </span>
                  )}
                </label>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="flex cursor-pointer items-center gap-2 type-body text-(--ink)">
                  <input
                    type="radio"
                    name="release-date"
                    className="size-4 accent-(--signal)"
                    checked={!form.releaseAsap}
                    onChange={() =>
                      save({
                        releaseAsap: false,
                        digitalReleaseDate: form.digitalReleaseDate ?? earliest ?? null,
                      })
                    }
                  />
                  {t('wizard.details.onDate')}
                </label>
                {!form.releaseAsap && (
                  <div className="w-56">
                    <DatePicker
                      value={form.digitalReleaseDate ?? undefined}
                      fromDate={new Date()}
                      onChange={(event) =>
                        save({ releaseAsap: false, digitalReleaseDate: pickedDate(event) })
                      }
                    />
                  </div>
                )}
              </div>
              {!form.releaseAsap && dateWarning && (
                <p className="flex items-start gap-1.5 rounded-md bg-(--warning-soft) px-3 py-2 type-body text-(--ink)">
                  <LuTriangleAlert className="mt-0.5 size-4 shrink-0 text-(--warning)" aria-hidden="true" />
                  {dateWarning.message}
                </p>
              )}
            </div>
          </fieldset>
        </div>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t('wizard.tracks.title')}
        action={
          tracksWithoutWriter.length > 1 && mainArtists.length > 0 ? (
            <button
              type="button"
              disabled={applying}
              onClick={() => void creditMainArtistEverywhere()}
              className="cursor-pointer type-body text-(--signal) link-sweep"
            >
              {t('wizard.tracks.byMainArtistAll')}
            </button>
          ) : undefined
        }
      >
        {tracks.length === 0 ? (
          <p className="type-body text-(--muted)">{t('wizard.tracks.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-(--line)">
            {tracks.map((track, index) => (
              <TrackRow
                key={track.id}
                track={track}
                index={index}
                people={allPeople}
                mainArtists={mainArtists}
                onPersonCreated={(person) => setPeople((current) => [...current, person])}
              />
            ))}
          </ul>
        )}
      </SectionCard>

      <WizardStepFooter />
    </>
  );
};

export default DetailsStep;
