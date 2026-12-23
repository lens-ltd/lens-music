import { ReactNode, useEffect, useId, useMemo, useState } from 'react';
import Combobox from '@/components/inputs/Combobox';
import DatePicker from '@/components/inputs/DatePicker';
import Modal from '@/components/modals/Modal';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useLabelOptions } from '@/hooks/labels/labelOptions.hooks';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { useUpdateTrackMutation } from '@/state/api/apiMutationSlice';
import {
  useGetLabelQuery,
  useLazyFetchStoresQuery,
} from '@/state/api/apiQuerySlice';
import { ReleaseRightsLine, ReleaseTerritoryMode } from '@/types/models/release.types';
import { Store } from '@/types/models/store.types';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { formatDate } from '@/utils/strings.helper';
import { toast } from 'sonner';
import ReleaseTerritoryDetailsSection from '../wizard-steps/components/ReleaseTerritoryDetailsSection';
import RelatedReleasesSection from '../wizard-steps/components/RelatedReleasesSection';
import ReleaseLabelsSection from '../wizard-steps/components/ReleaseLabelsSection';
import StoreSelectionField from '../wizard-steps/components/StoreSelectionField';
import TerritoryScopeField from '../wizard-steps/components/TerritoryScopeField';
import { useWizard } from './wizard.context';
import { toIsoDate } from './wizard.helpers';

const NO_LABEL = 'none';

/** A date from the picker, as `YYYY-MM-DD`. */
// eslint-disable-next-line react-refresh/only-export-components
export const pickedDate = (event: unknown): string | null => {
  const raw =
    (event as { target?: { value?: unknown } })?.target?.value ?? (event as unknown);
  if (!raw) return null;
  const date = raw instanceof Date ? raw : new Date(raw as string);
  return Number.isNaN(date.getTime()) ? null : toIsoDate(date);
};

/**
 * One line of Setup: the setting, its current value, and either a switch or
 * an Edit link that opens the setting in place.
 */
const SetupRow = ({
  label,
  value,
  field,
  toggle,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  value?: ReactNode;
  field?: string;
  /** A switch instead of the Edit link. */
  toggle?: { checked: boolean; onChange: (checked: boolean) => void };
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}) => {
  const { t } = useI18n();
  const panelId = useId();
  return (
    <li className="border-t border-(--line) py-2.5 first:border-t-0" data-field={field}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <span className="shrink-0 type-body text-(--ink)">{label}</span>
        <span className="flex min-w-0 items-center gap-2.5">
          {value !== undefined && (
            <span className="min-w-0 truncate type-meta" title={typeof value === 'string' ? value : undefined}>
              {value}
            </span>
          )}
          {toggle ? (
            <Switch
              checked={toggle.checked}
              onCheckedChange={toggle.onChange}
              aria-label={label}
              aria-controls={children ? panelId : undefined}
            />
          ) : (
            <button
              type="button"
              onClick={() => onOpenChange?.(!open)}
              aria-expanded={open}
              aria-controls={panelId}
              className="shrink-0 cursor-pointer type-body text-(--signal) link-sweep"
            >
              {open ? t('wizard.setup.done') : t('wizard.setup.edit')}
              <span className="sr-only"> {label}</span>
            </button>
          )}
        </span>
      </div>
      {open && children && (
        <div id={panelId} className="mt-3 pb-1">
          {children}
        </div>
      )}
    </li>
  );
};

const FieldLabel = ({ htmlFor, children, hint }: { htmlFor: string; children: ReactNode; hint?: string }) => (
  <label htmlFor={htmlFor} className="mb-1 block">
    <span className="type-meta text-(--ink)">{children}</span>
    {hint && <span className="block type-meta">{hint}</span>}
  </label>
);

const RightsLineInputs = ({
  id,
  label,
  hint,
  line,
  fallback,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  line?: ReleaseRightsLine | null;
  fallback: ReleaseRightsLine;
  onChange: (line: ReleaseRightsLine | null) => void;
}) => {
  const { t } = useI18n();
  const [year, setYear] = useState(String(line?.year ?? ''));
  const [owner, setOwner] = useState(line?.owner ?? '');
  const commit = (nextYear: string, nextOwner: string) => {
    if (!nextOwner.trim() && !nextYear.trim()) {
      onChange(null);
      return;
    }
    onChange({
      year: Number(nextYear) || fallback.year,
      owner: nextOwner.trim() || fallback.owner,
    });
  };
  return (
    <div>
      <FieldLabel htmlFor={`${id}-owner`} hint={hint}>
        {label}
      </FieldLabel>
      <div className="flex gap-2">
        <Input
          aria-label={t('wizard.rights.year', { line: label })}
          className="w-20 shrink-0"
          inputMode="numeric"
          maxLength={4}
          value={year}
          placeholder={String(fallback.year)}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, '');
            setYear(next);
            if (next.length === 4 || next.length === 0) commit(next, owner);
          }}
        />
        <Input
          id={`${id}-owner`}
          value={owner}
          placeholder={fallback.owner}
          onChange={(event) => {
            setOwner(event.target.value);
            commit(year, event.target.value);
          }}
        />
      </div>
    </div>
  );
};

/**
 * Everything an artist can skip, each with its default already showing
 * (section 9). An artist who never opens Setup still submits a complete
 * release.
 */
const ReleaseSetupRail = () => {
  const { t } = useI18n();
  const { release, form, save, readiness, refresh } = useWizard();
  const [open, setOpen] = useState<string | null>(null);
  const [modal, setModal] = useState<'labels' | 'related' | 'titles' | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const labels = useLabelOptions();
  const [fetchStores] = useLazyFetchStoresQuery();
  const [updateTrack] = useUpdateTrackMutation();

  const hasOwnCodes = Boolean(form.upc) || (release.tracks ?? []).some((track) => track.isrc);
  const [ownCodes, setOwnCodes] = useState(hasOwnCodes);
  const [preorder, setPreorder] = useState(Boolean(form.preorderDate));
  const [releasedBefore, setReleasedBefore] = useState(
    Boolean(form.originalReleaseDate) &&
      form.originalReleaseDate !== form.digitalReleaseDate,
  );

  useEffect(() => {
    void fetchStores({ isActive: true })
      .unwrap()
      .then((response) => setStores(response?.data ?? []))
      .catch(() => undefined);
  }, [fetchStores]);

  const toggleRow = (name: string) => (next: boolean) => setOpen(next ? name : null);

  // The chosen label may not be among the first ones the list holds.
  const seenLabel = labels.labelOf(form.primaryLabelId);
  const { data: chosenLabel } = useGetLabelQuery(
    { id: form.primaryLabelId ?? '' },
    { skip: !form.primaryLabelId || Boolean(seenLabel) || labels.isLoading },
  );
  const labelName = seenLabel ?? (form.primaryLabelId ? chosenLabel?.data?.name : undefined);
  const mainArtist = release.mainArtists?.[0]?.name;
  const releaseDate = form.releaseAsap
    ? readiness?.earliestReleaseDate
    : (form.digitalReleaseDate ?? undefined);
  const defaultLine = useMemo<ReleaseRightsLine>(
    () => ({
      year: releaseDate ? new Date(releaseDate).getFullYear() : new Date().getFullYear(),
      owner: labelName || mainArtist || t('wizard.rights.ownerFallback'),
    }),
    [labelName, mainArtist, releaseDate, t],
  );
  const rightsSummary = `${form.pLine?.year ?? defaultLine.year} ${form.pLine?.owner ?? defaultLine.owner}`;

  const storesSummary = form.autoAddNewStores
    ? t('wizard.stores.summaryAll', { count: stores.length })
    : t('wizard.stores.summarySome', { count: form.storeIds.length, total: stores.length });
  const territorySummary =
    form.territoryMode === ReleaseTerritoryMode.WORLDWIDE
      ? t('wizard.territories.worldwide')
      : form.territoryMode === ReleaseTerritoryMode.INCLUDE
        ? t('wizard.territories.summaryInclude', { count: form.territories.length })
        : t('wizard.territories.summaryExclude', { count: form.territories.length });

  const saveIsrc = async (trackId: string, value: string) => {
    try {
      await updateTrack({ id: trackId, body: { isrc: value.trim() || null } }).unwrap();
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.codes.isrcFailed')));
    }
  };

  return (
    <section aria-labelledby="wizard-setup-title">
      <h2 id="wizard-setup-title" className="type-card-title text-(--ink)">
        {t('wizard.setup.title')}
      </h2>
      <p className="mt-1 type-meta">{t('wizard.setup.description')}</p>
      <ul className="mt-3 flex flex-col">
        <SetupRow
          label={t('wizard.stores.label')}
          value={storesSummary}
          field="stores"
          open={open === 'stores'}
          onOpenChange={toggleRow('stores')}
        >
          <StoreSelectionField
            stores={stores}
            autoAddNewStores={form.autoAddNewStores}
            storeIds={form.storeIds}
            fixedStoreIds={release.fixedStoreIds}
            onChange={save}
          />
        </SetupRow>

        <SetupRow
          label={t('wizard.territories.label')}
          value={territorySummary}
          field="territories"
          open={open === 'territories'}
          onOpenChange={toggleRow('territories')}
        >
          <TerritoryScopeField
            mode={form.territoryMode}
            territories={form.territories}
            onChange={save}
          />
        </SetupRow>

        <SetupRow
          label={t('wizard.preorder.label')}
          field="preorderDate"
          toggle={{
            checked: preorder,
            onChange: (on) => {
              setPreorder(on);
              if (!on) save({ preorderDate: null });
            },
          }}
          open={preorder}
        >
          <p className="mb-1.5 type-meta">{t('wizard.preorder.hint')}</p>
          <DatePicker
            value={form.preorderDate ?? undefined}
            fromDate={new Date()}
            placeholder={t('wizard.preorder.placeholder')}
            onChange={(event) => save({ preorderDate: pickedDate(event) })}
          />
        </SetupRow>

        <SetupRow
          label={t('wizard.releasedBefore.label')}
          field="originalReleaseDate"
          toggle={{
            checked: releasedBefore,
            onChange: (on) => {
              setReleasedBefore(on);
              if (!on) save({ originalReleaseDate: null });
            },
          }}
          open={releasedBefore}
        >
          <p className="mb-1.5 type-meta">{t('wizard.releasedBefore.hint')}</p>
          <DatePicker
            value={form.originalReleaseDate ?? undefined}
            toDate={new Date()}
            placeholder={t('wizard.releasedBefore.placeholder')}
            onChange={(event) => save({ originalReleaseDate: pickedDate(event) })}
          />
        </SetupRow>

        <SetupRow
          label={t('wizard.rights.label')}
          value={rightsSummary}
          field="pLine"
          open={open === 'rights'}
          onOpenChange={toggleRow('rights')}
        >
          <div className="flex flex-col gap-3">
            <RightsLineInputs
              id="wizard-c-line"
              label={t('wizard.rights.cLine')}
              hint={t('wizard.rights.cLineHint')}
              line={form.cLine}
              fallback={defaultLine}
              onChange={(cLine) => save({ cLine })}
            />
            <RightsLineInputs
              id="wizard-p-line"
              label={t('wizard.rights.pLine')}
              hint={t('wizard.rights.pLineHint')}
              line={form.pLine}
              fallback={defaultLine}
              onChange={(pLine) => save({ pLine })}
            />
          </div>
        </SetupRow>

        <SetupRow
          label={t('wizard.label.label')}
          value={labelName ?? t('wizard.label.none')}
          field="label"
          open={open === 'label'}
          onOpenChange={toggleRow('label')}
        >
          <p className="mb-1.5 type-meta">{t('wizard.label.hint')}</p>
          <Combobox
            ariaLabel={t('wizard.label.label')}
            value={form.primaryLabelId ?? NO_LABEL}
            options={[
              { label: t('wizard.label.none'), value: NO_LABEL },
              ...labels.options,
            ]}
            onSearchChange={labels.onSearchChange}
            triggerLabel={form.primaryLabelId ? labelName : undefined}
            onChange={(value) =>
              save({ primaryLabelId: !value || value === NO_LABEL ? null : value })
            }
          />
          <button
            type="button"
            onClick={() => setModal('labels')}
            className="mt-2 cursor-pointer type-body text-(--signal) link-sweep"
          >
            {t('wizard.label.more')}
          </button>
        </SetupRow>

        {!release.revisionOfId && (
          <SetupRow
            label={t('wizard.codes.label')}
            field="upc"
            toggle={{
              checked: ownCodes,
              onChange: (on) => {
                setOwnCodes(on);
                if (!on && form.upc) save({ upc: null });
              },
            }}
            open={ownCodes}
          >
            <p className="mb-2 type-meta">{t('wizard.codes.hint')}</p>
            <div className="flex flex-col gap-2.5">
              <div>
                <FieldLabel htmlFor="wizard-upc">{t('wizard.codes.upc')}</FieldLabel>
                <Input
                  id="wizard-upc"
                  inputMode="numeric"
                  maxLength={13}
                  defaultValue={form.upc ?? ''}
                  placeholder={t('wizard.codes.upcPlaceholder')}
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '');
                    // Saved once it is a whole code, or cleared.
                    if (digits.length === 0) save({ upc: null });
                    else if (digits.length === 12 || digits.length === 13) save({ upc: digits });
                  }}
                />
              </div>
              {(release.tracks ?? []).map((track) => (
                <div key={track.id} data-field={`tracks.${track.id}.isrc`}>
                  <FieldLabel htmlFor={`wizard-isrc-${track.id}`}>
                    {t('wizard.codes.isrc', { track: track.title || String(track.trackNumber) })}
                  </FieldLabel>
                  <Input
                    id={`wizard-isrc-${track.id}`}
                    maxLength={15}
                    defaultValue={track.isrc ?? ''}
                    placeholder="AA-XXX-26-00001"
                    onBlur={(event) => {
                      if ((event.target.value.trim() || '') !== (track.isrc ?? '')) {
                        void saveIsrc(track.id, event.target.value);
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          </SetupRow>
        )}

        <SetupRow
          label={t('wizard.more.label')}
          field="more"
          open={open === 'more'}
          onOpenChange={toggleRow('more')}
        >
          <div className="flex flex-col gap-2.5">
            <div>
              <FieldLabel htmlFor="wizard-version" hint={t('wizard.more.versionHint')}>
                {t('wizard.more.version')}
              </FieldLabel>
              <Input
                id="wizard-version"
                defaultValue={form.titleVersion ?? ''}
                onChange={(event) => save({ titleVersion: event.target.value || null })}
              />
            </div>
            <div>
              <FieldLabel htmlFor="wizard-description">{t('wizard.more.description')}</FieldLabel>
              <textarea
                id="wizard-description"
                rows={3}
                className={cn('field-chrome h-auto w-full py-2 type-body')}
                defaultValue={form.description ?? ''}
                onChange={(event) => save({ description: event.target.value || null })}
              />
            </div>
            <div>
              <FieldLabel htmlFor="wizard-keywords" hint={t('wizard.more.keywordsHint')}>
                {t('wizard.more.keywords')}
              </FieldLabel>
              <Input
                id="wizard-keywords"
                defaultValue={form.keywords.join(', ')}
                onChange={(event) =>
                  save({
                    keywords: event.target.value
                      .split(',')
                      .map((keyword) => keyword.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>
            <div>
              <FieldLabel htmlFor="wizard-marketing" hint={t('wizard.more.marketingHint')}>
                {t('wizard.more.marketing')}
              </FieldLabel>
              <textarea
                id="wizard-marketing"
                rows={2}
                className="field-chrome h-auto w-full py-2 type-body"
                defaultValue={form.marketingComment ?? ''}
                onChange={(event) => save({ marketingComment: event.target.value || null })}
              />
            </div>
            <button
              type="button"
              onClick={() => setModal('related')}
              className="cursor-pointer self-start type-body text-(--signal) link-sweep"
            >
              {t('wizard.more.related')}
            </button>
            <button
              type="button"
              onClick={() => setModal('titles')}
              className="cursor-pointer self-start type-body text-(--signal) link-sweep"
            >
              {t('wizard.titles.heading')}
            </button>
          </div>
        </SetupRow>
      </ul>

      {form.preorderDate && releaseDate && form.preorderDate >= releaseDate && (
        <p className="mt-2 type-meta text-(--danger)" role="alert">
          {t('wizard.preorder.afterRelease', { date: formatDate(releaseDate, 'D MMM YYYY') })}
        </p>
      )}

      <Modal
        isOpen={modal === 'labels'}
        onClose={() => {
          setModal(null);
          void refresh();
        }}
        heading={t('wizard.label.more')}
        className="max-w-3xl"
      >
        {modal === 'labels' && <ReleaseLabelsSection releaseId={release.id} />}
      </Modal>
      <Modal
        isOpen={modal === 'related'}
        onClose={() => setModal(null)}
        heading={t('wizard.more.related')}
        className="max-w-3xl"
      >
        {modal === 'related' && <RelatedReleasesSection releaseId={release.id} />}
      </Modal>
      <Modal
        isOpen={modal === 'titles'}
        onClose={() => setModal(null)}
        heading={t('wizard.titles.heading')}
        className="max-w-3xl"
      >
        {modal === 'titles' && (
          <ReleaseTerritoryDetailsSection
            releaseId={release.id}
            mode={form.territoryMode}
            territories={form.territories}
            onDone={() => setModal(null)}
          />
        )}
      </Modal>
    </section>
  );
};

export default ReleaseSetupRail;
