import { ActionRow } from '@/components/layout/PageFooter';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import Input from '@/components/inputs/Input';
import TextArea from '@/components/inputs/TextArea';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useRecordDeliveryStatusMutation } from '@/state/api/apiMutationSlice';
import { DeliveryDetail, InboundStatus } from '@/types/models/delivery.types';
import { apiErrorMessage } from '@/utils/api-error';

const ALL_STORES = 'ALL';

interface RecordDeliveryResultModalProps {
  delivery: DeliveryDetail;
  isOpen: boolean;
  onClose: () => void;
  onDone: () => void;
}

/**
 * What the partner or a store said about a delivery, typed in by hand. A
 * manual partner sends nothing back, so this is how its results arrive.
 */
const RecordDeliveryResultModal = ({
  delivery,
  isOpen,
  onClose,
  onDone,
}: RecordDeliveryResultModalProps) => {
  const { t } = useI18n();
  const [recordStatus, { isLoading }] = useRecordDeliveryStatusMutation();
  const takedown = delivery.type === 'TAKEDOWN';
  const statuses: InboundStatus[] = takedown
    ? ['ACCEPTED', 'TAKEN_DOWN', 'REJECTED', 'FAILED']
    : ['ACCEPTED', 'PROCESSING', 'LIVE', 'REJECTED', 'FAILED'];

  const [status, setStatus] = useState<InboundStatus>('ACCEPTED');
  const [storeId, setStoreId] = useState(ALL_STORES);
  const [storeUrl, setStoreUrl] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStatus('ACCEPTED');
      setStoreId(ALL_STORES);
      setStoreUrl('');
      setMessage('');
    }
  }, [isOpen]);

  const oneStore = storeId !== ALL_STORES;
  const askForLink = status === 'LIVE' && oneStore;

  const submit = async () => {
    try {
      await recordStatus({
        id: delivery.id,
        body: {
          status,
          ...(oneStore ? { storeId } : {}),
          ...(askForLink && storeUrl.trim() ? { storeUrl: storeUrl.trim() } : {}),
          ...(message.trim() ? { message: message.trim() } : {}),
        },
      }).unwrap();
      toast.success(t('delivery.record.done'));
      onDone();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('delivery.record.error')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('delivery.record.heading')}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p className="type-body text-(--muted)">{t('delivery.record.body')}</p>
        <Combobox
          label={t('delivery.record.result')}
          required
          value={status}
          onChange={(value) => value && setStatus(value as InboundStatus)}
          options={statuses.map((item) => ({
            label: t(`delivery.result.${item.toLowerCase()}`),
            value: item,
          }))}
        />
        <Combobox
          label={t('delivery.record.store')}
          required
          value={storeId}
          onChange={(value) => setStoreId(value || ALL_STORES)}
          options={[
            { label: t('delivery.record.allStores'), value: ALL_STORES },
            ...delivery.stores.map((store) => ({ label: store.name, value: store.id })),
          ]}
        />
        {askForLink && (
          <Input
            label={t('delivery.record.link')}
            type="url"
            value={storeUrl}
            placeholder="https://"
            onChange={(event) => setStoreUrl(event.target.value)}
          />
        )}
        <TextArea
          label={t('delivery.record.note')}
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button primary submit isLoading={isLoading}>
            {t('delivery.record.action')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default RecordDeliveryResultModal;
