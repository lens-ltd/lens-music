import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LuCircleAlert } from 'react-icons/lu';
import { toast } from 'sonner';
import EmailConfirmationBanner from '@/components/feedbacks/EmailConfirmationBanner';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import CoverThumb from '@/components/layout/CoverThumb';
import SectionCard from '@/components/layout/SectionCard';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { LANGUAGES_LIST } from '@/constants/languages.constants';
import { useEmailConfirmation } from '@/hooks/auth/useEmailConfirmation';
import { useI18n } from '@/i18n/i18n';
import { useSubmitReleaseMutation } from '@/state/api/apiMutationSlice';
import {
  ReadinessIssue,
  ReleaseParentalAdvisory,
  ReleaseTerritoryMode,
} from '@/types/models/release.types';
import { ReleaseGenreType } from '@/types/models/releaseGenre.types';
import { ReleaseLabelType } from '@/types/models/releaseLabel.types';
import { isEmailUnverifiedError } from '@/utils/emailConfirmation.helper';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { releaseTypeForTrackCount } from '@/utils/releases.helper';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import ReleaseChangesSection from '../ReleaseChangesSection';
import { MissingList } from '../wizard/ReleaseOverviewRail';
import { useWizard } from '../wizard/wizard.context';
import { blockersIn, formatDuration, primaryAudioOf } from '../wizard/wizard.helpers';
import WizardStepFooter from '../wizard/WizardStepFooter';

const WRITING_ROLES = ['SONGWRITER', 'COMPOSER', 'LYRICIST'];

const EditLink = ({ onClick, label }: { onClick: () => void; label: string }) => {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer type-body text-(--signal) link-sweep"
    >
      {t('wizard.setup.edit')}
      <span className="sr-only"> {label}</span>
    </button>
  );
};

/**
 * Step 3: the release as it will be sent, read-only, with what is missing at
 * the top and the rights confirmation directly above the one button
 * (WIZ-37).
 */
const ReviewStep = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { release, form, readiness, issues, goToStep, openSetup, flush, refresh, uploads } =
    useWizard();
  const [confirmed, setConfirmed] = useState(false);
  const [serverIssues, setServerIssues] = useState<ReadinessIssue[]>([]);
  const [submitRelease, { isLoading }] = useSubmitReleaseMutation();
  const { needsConfirmation, refresh: refreshAccount } = useEmailConfirmation();

  const tracks = release.tracks ?? [];
  const blockers = blockersIn(issues);
  const systemIssues = serverIssues.filter((issue) => issue.section === 'system');
  const blocked = blockers.length > 0 || uploads.isUploading;

  const artists = (release.mainArtists ?? []).map((artist) => artist.name).join(', ');
  const genre = release.genres?.find((item) => item.type === ReleaseGenreType.PRIMARY)?.genre?.name;
  const language = LANGUAGES_LIST.find((item) => item.code === form.primaryLanguage)?.name;
  const label = release.releaseLabels?.find((item) => item.type === ReleaseLabelType.PRIMARY)
    ?.label?.name;
  const date = form.releaseAsap
    ? readiness?.earliestReleaseDate
    : (form.digitalReleaseDate ?? undefined);
  const year = date ? new Date(date).getFullYear() : new Date().getFullYear();
  const owner = label || release.mainArtists?.[0]?.name || '';
  const explicit = tracks.some(
    (track) => track.parentalAdvisory === ReleaseParentalAdvisory.EXPLICIT,
  );
  const line = (value: typeof form.cLine, symbol: string) =>
    `${symbol} ${value?.year ?? year} ${value?.owner ?? owner}`.trim();
  const ownIsrcs = tracks.filter((track) => track.isrc).length;

  const submit = async () => {
    setServerIssues([]);
    if (!(await flush())) return;
    try {
      const response = await submitRelease({ id: release.id, rightsConfirmed: true }).unwrap();
      if (response?.data?.valid) {
        toast.success(t('wizard.review.submitted'));
        navigate(`/releases/${release.id}/submitted`, { replace: true });
        return;
      }
      setServerIssues(response?.data?.issues ?? []);
      await refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.review.submitFailed')));
      // The API knows the address is not confirmed; show the notice here too.
      if (isEmailUnverifiedError(error)) void refreshAccount();
    }
  };

  const rows = (items: [string, ReactNode][]) => (
    <KeyValueList>
      {items.map(([key, value]) => (
        <KeyValuePair key={key} keyText={key} valueText={value || undefined} emptyText="—" />
      ))}
    </KeyValueList>
  );

  return (
    <>
      {(blockers.length > 0 || systemIssues.length > 0) && (
        <section
          className="rounded-md bg-(--danger-soft) px-4 py-3"
          role="alert"
          aria-labelledby="wizard-blockers-title"
        >
          <h2 id="wizard-blockers-title" className="flex items-center gap-2 type-body text-(--ink)">
            <LuCircleAlert className="size-4 shrink-0 text-(--danger)" aria-hidden="true" />
            {blockers.length > 0
              ? t('wizard.review.blockers', { count: blockers.length })
              : t('wizard.review.systemBlocked')}
          </h2>
          <MissingList className="mt-2 pl-6" />
          {systemIssues.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 pl-6 type-body text-(--ink)">
              {systemIssues.map((issue) => (
                <li key={issue.code}>{issue.message}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {release.revisionOfId && <ReleaseChangesSection changeId={release.id} />}

      <SectionCard
        title={t('wizard.details.release')}
        action={<EditLink onClick={() => goToStep('details')} label={t('wizard.details.release')} />}
      >
        <div className="mb-4 flex items-center gap-3">
          <CoverThumb url={release.coverArtUrl} className="size-16" />
          <div className="min-w-0">
            <p className="type-emphasis type-body-lg text-(--ink) [overflow-wrap:anywhere]">
              {form.title || t('wizard.untitled')}
            </p>
            <p className="type-meta">{artists || t('wizard.overview.noArtist')}</p>
          </div>
        </div>
        {rows([
          [t('wizard.details.genre'), genre],
          [t('wizard.details.language'), language],
          [
            t('wizard.details.type'),
            capitalizeString(form.type ?? releaseTypeForTrackCount(tracks.length)),
          ],
          [
            t('wizard.details.releaseDate'),
            date
              ? `${formatDate(date, 'D MMM YYYY')}${form.releaseAsap ? ` (${t('wizard.details.asap').toLowerCase()})` : ''}`
              : undefined,
          ],
          [
            t('wizard.tracks.explicit'),
            explicit ? t('wizard.review.yes') : t('wizard.review.no'),
          ],
        ])}
      </SectionCard>

      <SectionCard
        title={t('wizard.review.tracks', { count: tracks.length })}
        action={<EditLink onClick={() => goToStep('music')} label={t('wizard.steps.music')} />}
      >
        {tracks.length === 0 ? (
          <p className="type-body text-(--muted)">{t('wizard.tracks.empty')}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-(--line)">
            {tracks.map((track, index) => {
              const writers = Array.from(
                new Set(
                  (track.trackContributors ?? [])
                    .filter((credit) => WRITING_ROLES.includes(credit.role))
                    .map((credit) => credit.contributor?.displayName || credit.contributor?.name),
                ),
              )
                .filter(Boolean)
                .join(', ');
              return (
                <li key={track.id} className="flex items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="w-5 shrink-0 text-right type-meta tabular-nums">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate type-body text-(--ink)">
                      {track.title || t('wizard.untitledTrack')}
                    </p>
                    <p className="truncate type-meta">
                      {writers
                        ? t('wizard.review.writtenBy', { names: writers })
                        : t('wizard.review.noWriter')}
                    </p>
                  </div>
                  <span className="shrink-0 type-meta tabular-nums">
                    {formatDuration(primaryAudioOf(track)?.durationMs)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>

      <SectionCard
        title={t('wizard.setup.title')}
        description={t('wizard.review.setupDescription')}
        action={<EditLink onClick={openSetup} label={t('wizard.setup.title')} />}
      >
        {rows([
          [
            t('wizard.stores.label'),
            form.autoAddNewStores
              ? t('wizard.review.allStores')
              : t('wizard.review.someStores', { count: form.storeIds.length }),
          ],
          [
            t('wizard.territories.label'),
            form.territoryMode === ReleaseTerritoryMode.WORLDWIDE
              ? t('wizard.territories.worldwide')
              : form.territoryMode === ReleaseTerritoryMode.INCLUDE
                ? t('wizard.territories.summaryInclude', { count: form.territories.length })
                : t('wizard.territories.summaryExclude', { count: form.territories.length }),
          ],
          [t('wizard.rights.label'), `${line(form.cLine, '©')} · ${line(form.pLine, '℗')}`],
          [t('wizard.label.label'), label ?? t('wizard.label.none')],
          [
            t('wizard.review.codes'),
            form.upc || ownIsrcs > 0
              ? t('wizard.review.ownCodes')
              : t('wizard.review.codesAssigned'),
          ],
          ...(form.preorderDate
            ? ([[t('wizard.preorder.label'), formatDate(form.preorderDate, 'D MMM YYYY')]] as [
                string,
                ReactNode,
              ][])
            : []),
        ])}
      </SectionCard>

      <label
        className="flex cursor-pointer items-start gap-2.5 type-body text-(--ink)"
        data-field="rightsConfirmed"
      >
        <Checkbox
          className="mt-0.5"
          checked={confirmed}
          onCheckedChange={(value) => setConfirmed(value === true)}
        />
        <span>{t('wizard.review.rights')}</span>
      </label>

      <EmailConfirmationBanner variant="inline" />

      <WizardStepFooter
        primary={
          <Button
            type="button"
            disabled={!confirmed || blocked || isLoading || needsConfirmation}
            onClick={() => void submit()}
          >
            {isLoading ? t('wizard.review.submitting') : t('wizard.review.submit')}
          </Button>
        }
      />
      {uploads.isUploading && (
        <p className="text-right type-meta" role="status">
          {t('wizard.review.uploading')}
        </p>
      )}
    </>
  );
};

export default ReviewStep;
