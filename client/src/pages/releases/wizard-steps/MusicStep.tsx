import { ActionRow } from '@/components/layout/PageFooter';
import { DragEvent, ReactNode, useRef, useState } from 'react';
import {
  LuArrowDown,
  LuArrowUp,
  LuCircleAlert,
  LuCircleCheck,
  LuImage,
  LuLoaderCircle,
  LuMusic,
  LuRotateCw,
  LuTrash2,
  LuX,
} from 'react-icons/lu';
import { toast } from 'sonner';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import {
  useDeleteTrackMutation,
  useReorderTracksMutation,
  useUploadReleaseCoverArtMutation,
} from '@/state/api/apiMutationSlice';
import { ReadinessIssue } from '@/types/models/release.types';
import { Track } from '@/types/models/track.types';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { UploadItem } from '../wizard/useAudioUploadQueue';
import { useWizard } from '../wizard/wizard.context';
import {
  AUDIO_ACCEPT,
  COVER_ACCEPT,
  coverProblem,
  formatDuration,
  coverRefusal,
  MAX_COVER_PIXELS,
  MIN_COVER_PIXELS,
  primaryAudioOf,
} from '../wizard/wizard.helpers';
import WizardStepFooter from '../wizard/WizardStepFooter';

const iconButton =
  'flex size-(--control-sm) cursor-pointer items-center justify-center rounded-md text-(--muted) transition-colors hover:bg-(--surface) hover:text-(--ink) disabled:cursor-not-allowed disabled:opacity-40';

/** A drop target that is also a button, so it works without a mouse. */
const DropZone = ({
  accept,
  multiple,
  onFiles,
  icon,
  title,
  hint,
  field,
  className,
  children,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  icon: ReactNode;
  title: string;
  hint: string;
  field: string;
  className?: string;
  children?: ReactNode;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      data-field={field}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        'relative rounded-md border border-dashed border-(--line-strong) bg-(--paper) transition-colors',
        over && 'border-(--signal) bg-(--signal-soft)',
        className,
      )}
    >
      {children}
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md px-4 py-6 text-center"
      >
        <span className="text-(--muted)" aria-hidden="true">
          {icon}
        </span>
        <span className="type-body text-(--ink)">{title}</span>
        <span className="type-meta">{hint}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFiles(files);
          event.target.value = '';
        }}
      />
    </div>
  );
};

const readImageSize = (file: File) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    image.src = url;
  });

/** Pass, fail or still checking, for one track's audio. */
const AudioResult = ({ track, issues }: { track: Track; issues: ReadinessIssue[] }) => {
  const { t } = useI18n();
  const audio = primaryAudioOf(track);
  const mine = issues.filter(
    (issue) => issue.trackId === track.id && issue.section === 'music',
  );
  const checking = mine.some((issue) => issue.code === 'audio.processing');
  const failed = mine.filter((issue) => issue.code !== 'audio.processing');

  if (checking) {
    return (
      <p className="flex items-center gap-1.5 type-meta">
        <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
        {t('wizard.music.checking')}
      </p>
    );
  }
  if (failed.length > 0) {
    return (
      <p className="flex items-start gap-1.5 type-meta text-(--danger)" role="alert">
        <LuCircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {failed.map((issue) => issue.message).join(' ')}
      </p>
    );
  }
  if (!audio) return null;
  const facts = [
    audio.fileType !== 'ORIGINAL' ? audio.fileType : null,
    audio.sampleRate ? `${(audio.sampleRate / 1000).toFixed(1).replace(/\.0$/, '')} kHz` : null,
    audio.bitDepth ? t('wizard.music.bitDepth', { bits: audio.bitDepth }) : null,
  ].filter(Boolean);
  return (
    <p className="flex items-center gap-1.5 type-meta">
      <LuCircleCheck className="size-3.5 text-(--success)" aria-hidden="true" />
      <span className="sr-only">{t('wizard.music.passed')}</span>
      {facts.join(' · ')}
    </p>
  );
};

const UploadRow = ({
  item,
  onRetry,
  onDismiss,
  canRetry,
}: {
  item: UploadItem;
  onRetry: () => void;
  onDismiss: () => void;
  canRetry: boolean;
}) => {
  const { t } = useI18n();
  const known = ['format', 'tooLarge', 'network', 'storage', 'sign', 'save'];
  const failed = item.status === 'failed';
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <LuMusic className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate type-body text-(--ink)">{item.name}</p>
        {failed ? (
          <p className="type-meta text-(--danger)" role="alert">
            {known.includes(item.error ?? '')
              ? t(`wizard.upload.error.${item.error}`)
              : item.error}
          </p>
        ) : (
          <div className="mt-1.5 flex items-center gap-2">
            <div
              className="h-1 flex-1 overflow-hidden rounded-full bg-(--surface)"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.progress}
              aria-label={t('wizard.upload.progress', { name: item.name })}
            >
              <div
                className="h-full bg-(--signal) transition-[width] duration-200"
                style={{ width: `${item.progress}%` }}
              />
            </div>
            <span className="w-16 shrink-0 text-right type-meta">
              {item.status === 'saving'
                ? t('wizard.upload.saving')
                : item.status === 'queued'
                  ? t('wizard.upload.queued')
                  : `${item.progress}%`}
            </span>
          </div>
        )}
      </div>
      {failed && canRetry && (
        <button type="button" onClick={onRetry} className={iconButton} aria-label={t('wizard.upload.retry', { name: item.name })}>
          <LuRotateCw className="size-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className={iconButton}
        aria-label={t(failed ? 'wizard.upload.dismiss' : 'wizard.upload.cancel', { name: item.name })}
      >
        <LuX className="size-4" />
      </button>
    </li>
  );
};

/**
 * Step 1: drop the audio and the cover. One track is made per file in drop
 * order, and each file is checked on the server with a pass or fail shown
 * beside it (WIZ-35).
 */
const MusicStep = () => {
  const { t } = useI18n();
  const { release, issues, refresh, uploads } = useWizard();
  const [uploadCover, { isLoading: coverIsUploading }] = useUploadReleaseCoverArtMutation();
  const [deleteTrack, { isLoading: isDeleting }] = useDeleteTrackMutation();
  const [reorderTracks, { isLoading: isReordering }] = useReorderTracksMutation();
  const [coverError, setCoverError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Track | null>(null);

  const tracks = release.tracks ?? [];
  // Stores have these recordings already.
  const isFixed = Boolean(release.revisionOfId);
  const coverIssues = issues.filter((issue) => issue.field === 'coverArt' && release.coverArtUrl);

  const onCover = async ([file]: File[]) => {
    setCoverError(null);
    const limits = { min: MIN_COVER_PIXELS, max: MAX_COVER_PIXELS };
    let size = { width: 0, height: 0 };
    try {
      size = await readImageSize(file);
      const problem = coverProblem({ type: file.type, bytes: file.size, ...size });
      if (problem) {
        setCoverError(t(`wizard.cover.error.${problem}`, { ...size, ...limits }));
        return;
      }
    } catch {
      setCoverError(t('wizard.cover.error.format'));
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    try {
      await uploadCover({ id: release.id, formData }).unwrap();
      await refresh();
    } catch (error) {
      const refusal = coverRefusal(error);
      setCoverError(
        refusal
          ? t(`wizard.cover.error.${refusal}`, { ...size, ...limits })
          : getApiErrorMessage(error, t('wizard.cover.error.upload')),
      );
    }
  };

  const move = async (index: number, by: -1 | 1) => {
    const order = tracks.map((track) => track.id);
    const target = index + by;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    try {
      await reorderTracks({ releaseId: release.id, trackIds: order }).unwrap();
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.music.reorderFailed')));
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await deleteTrack({ id: removing.id }).unwrap();
      setRemoving(null);
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.music.removeFailed')));
    }
  };

  return (
    <>
      <SectionCard
        variant="open"
        title={t('wizard.music.title')}
        description={t(isFixed ? 'releaseChange.music' : 'wizard.music.description')}
      >
        <div className="flex flex-col gap-3">
          {!isFixed && (
            <DropZone
              field="tracks"
              accept={AUDIO_ACCEPT}
              multiple
              onFiles={uploads.add}
              icon={<LuMusic className="size-5" />}
              title={t('wizard.music.drop')}
              hint={t('wizard.music.dropHint')}
            />
          )}

          {(tracks.length > 0 || uploads.items.length > 0) && (
            <ul className="flex flex-col divide-y divide-(--line) rounded-md border border-(--line) bg-(--paper)">
              {tracks.map((track, index) => (
                <li
                  key={track.id}
                  className="flex items-center gap-3 px-3 py-2.5"
                  data-field={`tracks.${track.id}.audio`}
                  tabIndex={-1}
                >
                  <span className="w-5 shrink-0 text-right type-meta tabular-nums">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate type-body text-(--ink)">
                      {track.title || t('wizard.untitledTrack')}
                    </p>
                    <AudioResult track={track} issues={issues} />
                  </div>
                  <span className="shrink-0 type-meta tabular-nums">
                    {formatDuration(primaryAudioOf(track)?.durationMs)}
                  </span>
                  <div className={cn('flex shrink-0 items-center', isFixed && 'hidden')}>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={index === 0 || isReordering}
                      onClick={() => void move(index, -1)}
                      aria-label={t('wizard.music.moveUp', { track: track.title })}
                    >
                      <LuArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={index === tracks.length - 1 || isReordering}
                      onClick={() => void move(index, 1)}
                      aria-label={t('wizard.music.moveDown', { track: track.title })}
                    >
                      <LuArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      onClick={() => setRemoving(track)}
                      aria-label={t('wizard.music.remove', { track: track.title })}
                    >
                      <LuTrash2 className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
              {uploads.items.map((item) => (
                <UploadRow
                  key={item.id}
                  item={item}
                  canRetry={uploads.canRetry(item.id)}
                  onRetry={() => uploads.retry(item.id)}
                  onDismiss={() => uploads.dismiss(item.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t('wizard.cover.title')}
        description={t('wizard.cover.description', { min: MIN_COVER_PIXELS, max: MAX_COVER_PIXELS })}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          {release.coverArtUrl && (
            <img
              src={release.coverArtUrl}
              alt={t('wizard.cover.alt')}
              className="size-36 shrink-0 rounded-md border border-(--line) object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <DropZone
              field="coverArt"
              accept={COVER_ACCEPT}
              onFiles={(files) => void onCover(files)}
              icon={
                coverIsUploading ? (
                  <LuLoaderCircle className="size-5 animate-spin" />
                ) : (
                  <LuImage className="size-5" />
                )
              }
              title={
                coverIsUploading
                  ? t('wizard.cover.uploading')
                  : release.coverArtUrl
                    ? t('wizard.cover.replace')
                    : t('wizard.cover.drop')
              }
              hint={t('wizard.cover.dropHint')}
            />
            {(coverError || coverIssues.length > 0) && (
              <p className="mt-2 flex items-start gap-1.5 type-meta text-(--danger)" role="alert">
                <LuCircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {coverError ?? coverIssues.map((issue) => issue.message).join(' ')}
              </p>
            )}
            {release.coverArtUrl && !coverError && coverIssues.length === 0 && (
              <p className="mt-2 flex items-center gap-1.5 type-meta">
                <LuCircleCheck className="size-3.5 text-(--success)" aria-hidden="true" />
                {t('wizard.cover.passed', {
                  width: release.coverArtWidth ?? 0,
                  height: release.coverArtHeight ?? 0,
                })}
              </p>
            )}
          </div>
        </div>
      </SectionCard>

      <WizardStepFooter />

      <Modal
        isOpen={Boolean(removing)}
        onClose={() => setRemoving(null)}
        heading={t('wizard.music.removeTitle')}
      >
        <p className="type-body text-(--muted)">
          {t('wizard.music.removeBody', { track: removing?.title ?? '' })}
        </p>
        <ActionRow className="mt-5">
          <Button type="button" variant="secondary" onClick={() => setRemoving(null)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="destructive" disabled={isDeleting} onClick={() => void remove()}>
            {t('wizard.music.removeConfirm')}
          </Button>
        </ActionRow>
      </Modal>
    </>
  );
};

export default MusicStep;
