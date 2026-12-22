import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/i18n';
import { useSaveReleaseMutation } from '@/state/api/apiMutationSlice';
import {
  useLazyGetReleaseQuery,
  useLazyGetReleaseReadinessQuery,
} from '@/state/api/apiQuerySlice';
import {
  ReadinessIssue,
  Release,
  ReleaseReadiness,
  SaveReleasePayload,
} from '@/types/models/release.types';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { useAudioUploadQueue } from './useAudioUploadQueue';
import {
  formFromRelease,
  primaryAudioOf,
  settleOverlay,
  stepForIssue,
  WizardForm,
  WizardStep,
} from './wizard.helpers';

export const AUTOSAVE_DELAY_MS = 800;
const PROBE_POLL_MS = 3000;

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'failed';

interface WizardContextValue {
  release: Release;
  /** The release's fields with unsaved edits laid over them. */
  form: WizardForm;
  readiness?: ReleaseReadiness;
  issues: ReadinessIssue[];
  step: WizardStep;
  goToStep: (step: WizardStep) => void;
  /** Queues a change; it is saved 800ms after the last one. */
  save: (patch: SaveReleasePayload) => void;
  /** Saves now. Resolves false when the save failed. */
  flush: () => Promise<boolean>;
  saveState: SaveState;
  savedAt?: Date;
  /** Reloads the release and what it still needs (after a track or cover change). */
  refresh: () => Promise<void>;
  /** Opens the step that holds a field, scrolls to it and focuses it. */
  focusField: (issue: Pick<ReadinessIssue, 'section' | 'field'>) => void;
  uploads: ReturnType<typeof useAudioUploadQueue>;
  /** Shows Setup: the rail on a wide screen, its sheet on a narrow one. */
  openSetup: () => void;
}

const WizardContext = createContext<WizardContextValue | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useWizard = (): WizardContextValue => {
  const value = useContext(WizardContext);
  if (!value) throw new Error('useWizard must be used inside ReleaseWizardProvider');
  return value;
};

/** Scrolls to a field marked `data-field` and focuses the control inside it. */
// eslint-disable-next-line react-refresh/only-export-components
export const focusFieldElement = (field: string): boolean => {
  const target = document.querySelector<HTMLElement>(
    `[data-field="${field.replace(/"/g, '')}"]`,
  );
  if (!target) return false;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const control = target.matches('input, button, textarea, [tabindex]')
    ? target
    : target.querySelector<HTMLElement>('input, button, textarea, [tabindex]');
  control?.focus({ preventScroll: true });
  return true;
};

export const ReleaseWizardProvider = ({
  release,
  setRelease,
  step,
  goToStep,
  openSetup,
  children,
}: {
  openSetup: () => void;
  release: Release;
  setRelease: (release: Release) => void;
  step: WizardStep;
  goToStep: (step: WizardStep) => void;
  children: ReactNode;
}) => {
  const { t } = useI18n();
  const [getRelease] = useLazyGetReleaseQuery();
  const [getReadiness] = useLazyGetReleaseReadinessQuery();
  const [saveRelease] = useSaveReleaseMutation();

  const [readiness, setReadiness] = useState<ReleaseReadiness>();
  const [overlay, setOverlay] = useState<SaveReleasePayload>({});
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<Date>();

  const id = release.id;
  const pending = useRef<SaveReleasePayload>({});
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const inFlight = useRef<Promise<boolean> | null>(null);
  const pendingFocus = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const [next, ready] = await Promise.all([
      getRelease({ id }).unwrap().catch(() => undefined),
      getReadiness({ id }).unwrap().catch(() => undefined),
    ]);
    if (next?.data) setRelease(next.data);
    if (ready?.data) setReadiness(ready.data);
  }, [getReadiness, getRelease, id, setRelease]);

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    const sent = pending.current;
    if (Object.keys(sent).length === 0) return true;
    pending.current = {};
    setSaveState('saving');
    const run = (async () => {
      try {
        await saveRelease({ id, body: sent }).unwrap();
        await refresh();
        setOverlay((current) => settleOverlay(current, sent, pending.current));
        setSavedAt(new Date());
        setSaveState(Object.keys(pending.current).length > 0 ? 'pending' : 'saved');
        return true;
      } catch (error) {
        // Keep the edit, and let a newer one for the same field win.
        pending.current = { ...sent, ...pending.current };
        setSaveState('failed');
        toast.error(getApiErrorMessage(error, t('wizard.save.failed')));
        return false;
      }
    })();
    inFlight.current = run;
    const ok = await run;
    if (inFlight.current === run) inFlight.current = null;
    return ok;
  }, [id, refresh, saveRelease, t]);

  const save = useCallback(
    (patch: SaveReleasePayload) => {
      pending.current = { ...pending.current, ...patch };
      setOverlay((current) => ({ ...current, ...patch }));
      setSaveState('pending');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  // What the release still needs, on arrival.
  useEffect(() => {
    void getReadiness({ id })
      .unwrap()
      .then((ready) => setReadiness(ready.data))
      .catch(() => undefined);
  }, [getReadiness, id]);

  // Leaving with an edit that is not on the server yet: save it, and warn if
  // the tab is closing before that can finish.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length === 0 && !inFlight.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      clearTimeout(timer.current);
      if (Object.keys(pending.current).length > 0) {
        void saveRelease({ id, body: pending.current });
        pending.current = {};
      }
    };
  }, [id, saveRelease]);

  const uploads = useAudioUploadQueue({ releaseId: id, onTracksChanged: refresh });

  // The server reads each new file in the background; ask again until it has.
  const isProbing = useMemo(
    () =>
      (release.tracks ?? []).some((track) => {
        const audio = primaryAudioOf(track);
        return audio && !audio.probedAt && !audio.sampleRate;
      }),
    [release.tracks],
  );
  useEffect(() => {
    if (!isProbing) return;
    const poll = setInterval(() => void refresh(), PROBE_POLL_MS);
    return () => clearInterval(poll);
  }, [isProbing, refresh]);

  const focusField = useCallback(
    (issue: Pick<ReadinessIssue, 'section' | 'field'>) => {
      const target = stepForIssue(issue);
      if (target === step) {
        focusFieldElement(issue.field);
        return;
      }
      pendingFocus.current = issue.field;
      goToStep(target);
    },
    [goToStep, step],
  );

  // After a step change asked for by `focusField`, once the field exists.
  useEffect(() => {
    const field = pendingFocus.current;
    if (!field) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => focusFieldElement(field));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const form = useMemo(
    () => ({ ...formFromRelease(release), ...overlay }) as WizardForm,
    [release, overlay],
  );

  const value = useMemo<WizardContextValue>(
    () => ({
      release,
      form,
      readiness,
      issues: readiness?.issues ?? [],
      step,
      goToStep,
      save,
      flush,
      saveState,
      savedAt,
      refresh,
      focusField,
      uploads,
      openSetup,
    }),
    [release, form, readiness, step, goToStep, save, flush, saveState, savedAt, refresh, focusField, uploads, openSetup],
  );

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
};
