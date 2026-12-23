import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useDeleteReleaseMutation } from '@/state/api/apiMutationSlice';
import { apiErrorMessage } from '@/utils/api-error';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useWizard } from './wizard.context';

/** Says that this draft changes a live release, and lets its owner give it up. */
const ReleaseChangeNote = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { release } = useWizard();
  const [isOpen, setIsOpen] = useState(false);
  const [remove, { isLoading }] = useDeleteReleaseMutation();
  if (!release.revisionOfId) return null;

  const discard = async () => {
    try {
      await remove({ id: release.id }).unwrap();
      toast.success(t('releaseChange.discard.done'));
      navigate(`/releases/${release.revisionOfId}`, { replace: true });
    } catch (error) {
      toast.error(apiErrorMessage(error, t('releaseChange.discard.error')));
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--line) bg-(--surface) px-4 py-3">
      <p className="min-w-0 flex-1 basis-60 type-body text-(--ink)">{t('releaseChange.note')}</p>
      <Button size="sm" onClick={() => setIsOpen(true)}>
        {t('releaseChange.discard.open')}
      </Button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        heading={t('releaseChange.discard.heading')}
      >
        <div className="flex w-full flex-col gap-4">
          <p className="type-body text-(--muted)">{t('releaseChange.discard.body')}</p>
          <ActionRow>
            <Button onClick={() => setIsOpen(false)}>{t('common.cancel')}</Button>
            <Button danger isLoading={isLoading} onClick={() => void discard()}>
              {t('releaseChange.discard.open')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </div>
  );
};

export default ReleaseChangeNote;
