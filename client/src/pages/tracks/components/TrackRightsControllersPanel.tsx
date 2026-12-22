import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import Input from '@/components/inputs/Input';
import Modal from '@/components/modals/Modal';
import {
  useCreateTrackRightsController,
  useDeleteTrackRightsController,
  useFetchTrackRightsControllers,
  useUpdateTrackRightsController,
} from '@/hooks/tracks/track-rights-controllers.hooks';
import {
  TrackRightType,
  TrackRightsController,
} from '@/types/models/trackRightsController.types';
import { capitalizeString } from '@/utils/strings.helper';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/i18n';

const rightTypeOptions = Object.values(TrackRightType).map((v) => ({
  value: v,
  label: capitalizeString(v),
}));

const parseTerritories = (raw: string) =>
  raw
    .split(/[,;\s]+/)
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);

type TrackRightsControllersPanelProps = {
  trackId: string | undefined;
};

/** The parties that hold delivery rights on a track. Shown to operations only. */
const TrackRightsControllersPanel = ({ trackId }: TrackRightsControllersPanelProps) => {
  const { t } = useI18n();
  const { fetchTrackRightsControllers, data, isFetching, isSuccess } =
    useFetchTrackRightsControllers();
  const { createTrackRightsController, isLoading: isCreating } =
    useCreateTrackRightsController();
  const { updateTrackRightsController, isLoading: isUpdating } =
    useUpdateTrackRightsController();
  const { deleteTrackRightsController, isLoading: isDeleting } =
    useDeleteTrackRightsController();

  const [controllerName, setControllerName] = useState('');
  const [rightType, setRightType] = useState(TrackRightType.MAKING_AVAILABLE_RIGHT);
  const [territoriesInput, setTerritoriesInput] = useState('');
  const [editingRow, setEditingRow] = useState<TrackRightsController | null>(null);
  const [editControllerName, setEditControllerName] = useState('');
  const [editRightType, setEditRightType] = useState(TrackRightType.MAKING_AVAILABLE_RIGHT);
  const [editTerritoriesInput, setEditTerritoriesInput] = useState('');

  useEffect(() => {
    if (trackId) {
      fetchTrackRightsControllers({ trackId });
    }
  }, [fetchTrackRightsControllers, trackId]);

  const rows: TrackRightsController[] = (isSuccess && data?.data) || [];

  const handleCreate = useCallback(async () => {
    if (!trackId) return;
    const name = controllerName.trim();
    if (!name) {
      toast.error(t('pages.tracks.rights.nameRequired'));
      return;
    }
    const territories = parseTerritories(territoriesInput);
    if (territories.length === 0) {
      toast.error(t('pages.tracks.rights.territoriesRequired'));
      return;
    }
    try {
      await createTrackRightsController({
        trackId,
        body: { controllerName: name, rightType, territories },
      }).unwrap();
      toast.success(t('pages.tracks.rights.added'));
      setControllerName('');
      setTerritoriesInput('');
      await fetchTrackRightsControllers({ trackId });
    } catch (e) {
      const msg =
        (e as { data?: { message?: string } })?.data?.message ||
        t('pages.tracks.rights.addError');
      toast.error(msg);
    }
  }, [
    controllerName,
    createTrackRightsController,
    fetchTrackRightsControllers,
    rightType,
    territoriesInput,
    trackId,
    t,
  ]);

  const handleDelete = async (trcId: string) => {
    if (!trackId) return;
    try {
      await deleteTrackRightsController({ trackId, trcId }).unwrap();
      toast.success(t('pages.tracks.rights.removed'));
      await fetchTrackRightsControllers({ trackId });
    } catch (e) {
      const msg =
        (e as { data?: { message?: string } })?.data?.message ||
        t('pages.tracks.rights.removeError');
      toast.error(msg);
    }
  };

  const openEdit = (row: TrackRightsController) => {
    setEditingRow(row);
    setEditControllerName(row.controllerName);
    setEditRightType(row.rightType);
    setEditTerritoriesInput(row.territories.join(', '));
  };

  const closeEdit = () => {
    setEditingRow(null);
    setEditControllerName('');
    setEditRightType(TrackRightType.MAKING_AVAILABLE_RIGHT);
    setEditTerritoriesInput('');
  };

  const handleUpdate = async () => {
    if (!trackId || !editingRow) return;

    const territories = parseTerritories(editTerritoriesInput);
    if (!editControllerName.trim()) {
      toast.error(t('pages.tracks.rights.nameRequired'));
      return;
    }
    if (territories.length === 0) {
      toast.error(t('pages.tracks.rights.territoriesRequired'));
      return;
    }

    try {
      await updateTrackRightsController({
        trackId,
        trcId: editingRow.id,
        body: {
          controllerName: editControllerName.trim(),
          rightType: editRightType,
          territories,
        },
      }).unwrap();
      toast.success(t('pages.tracks.rights.updated'));
      closeEdit();
      await fetchTrackRightsControllers({ trackId });
    } catch (e) {
      const msg =
        (e as { data?: { message?: string } })?.data?.message ||
        t('pages.tracks.rights.updateError');
      toast.error(msg);
    }
  };

  if (!trackId) {
    return null;
  }

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h3 className="type-body text-(--ink)">{t('pages.tracks.rights.title')}</h3>
        <p className="mt-0.5 type-meta">{t('pages.tracks.rights.description')}</p>
      </header>

      {isFetching ? (
        <p className="type-body text-(--muted)">{t('pages.tracks.rights.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="type-body text-(--muted)">{t('pages.tracks.rights.empty')}</p>
      ) : (
        <ul className="flex list-none flex-col gap-2 p-0">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-(--surface) px-3 py-2"
            >
              <div className="min-w-0">
                <p className="type-body text-(--ink)">{row.controllerName}</p>
                <p className="type-meta [overflow-wrap:anywhere]">
                  {capitalizeString(row.rightType)} · {row.territories.join(', ')}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="sm" styled={false} onClick={() => openEdit(row)}>
                  {t('pages.tracks.rights.edit')}
                </Button>
                <Button
                  size="sm"
                  styled={false}
                  disabled={isDeleting}
                  className="text-(--danger) hover:text-(--danger)"
                  onClick={() => void handleDelete(row.id)}
                >
                  {t('pages.tracks.rights.remove')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t('pages.tracks.rights.name')}
          required
          value={controllerName}
          onChange={(e) => setControllerName(e.target.value)}
          placeholder={t('pages.tracks.rights.namePlaceholder')}
        />
        <Combobox
          label={t('pages.tracks.rights.type')}
          required
          options={rightTypeOptions}
          value={rightType}
          onChange={(v) => setRightType(v as TrackRightType)}
        />
        <div className="sm:col-span-2">
          <Input
            label={t('pages.tracks.rights.territories')}
            required
            value={territoriesInput}
            onChange={(e) => setTerritoriesInput(e.target.value)}
            placeholder={t('pages.tracks.rights.territoriesPlaceholder')}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button onClick={() => void handleCreate()} isLoading={isCreating}>
          {t('pages.tracks.rights.add')}
        </Button>
      </div>

      <Modal
        isOpen={Boolean(editingRow)}
        onClose={closeEdit}
        heading={t('pages.tracks.rights.editTitle', {
          name: editingRow?.controllerName ?? '',
        })}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleUpdate();
          }}
        >
          <Input
            label={t('pages.tracks.rights.name')}
            required
            value={editControllerName}
            onChange={(e) => setEditControllerName(e.target.value)}
          />
          <Combobox
            label={t('pages.tracks.rights.type')}
            required
            options={rightTypeOptions}
            value={editRightType}
            onChange={(v) => setEditRightType(v as TrackRightType)}
          />
          <Input
            label={t('pages.tracks.rights.territories')}
            required
            value={editTerritoriesInput}
            onChange={(e) => setEditTerritoriesInput(e.target.value)}
            placeholder={t('pages.tracks.rights.territoriesPlaceholder')}
          />
          <footer className="flex flex-col gap-2 pt-2">
            <Button submit primary size="lg" className="w-full" isLoading={isUpdating}>
              {t('pages.tracks.save.action')}
            </Button>
            <Button type="button" className="w-full" onClick={closeEdit}>
              {t('pages.tracks.cancel')}
            </Button>
          </footer>
        </form>
      </Modal>
    </section>
  );
};

export default TrackRightsControllersPanel;
