import { ActionRow } from '@/components/layout/PageFooter';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import TextArea from '@/components/inputs/TextArea';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useRequestTakedownMutation } from '@/state/api/apiMutationSlice';
import { apiErrorMessage } from '@/utils/api-error';

interface RequestTakedownModalProps {
  releaseId: string;
  title: string;
  isOpen: boolean;
  onClose: () => void;
  onDone: () => void;
}

/** The owner asks for a release to come off the stores, and says why. */
const RequestTakedownModal = ({
  releaseId,
  title,
  isOpen,
  onClose,
  onDone,
}: RequestTakedownModalProps) => {
  const { t } = useI18n();
  const [requestTakedown, { isLoading }] = useRequestTakedownMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(undefined);
    }
  }, [isOpen]);

  const submit = async () => {
    if (reason.trim().length < 3) {
      setError(t('takedown.request.required'));
      return;
    }
    try {
      await requestTakedown({ releaseId, reason: reason.trim() }).unwrap();
      toast.success(t('takedown.request.done'));
      onDone();
      onClose();
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('takedown.request.error')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('takedown.request.heading', { title })}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p className="type-body text-(--muted)">{t('takedown.request.body')}</p>
        <TextArea
          label={t('takedown.request.reason')}
          rows={4}
          required
          value={reason}
          errorMessage={error}
          onChange={(event) => {
            setReason(event.target.value);
            setError(undefined);
          }}
        />
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button danger submit isLoading={isLoading}>
            {t('takedown.request.action')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default RequestTakedownModal;
