import { ActionRow } from '@/components/layout/PageFooter';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Modal from '@/components/modals/Modal';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/i18n';
import { useUpdateDeliveryPartnerMutation } from '@/state/api/apiMutationSlice';
import { DeliveryPartner } from '@/types/models/delivery.types';
import { apiErrorMessage } from '@/utils/api-error';
import PartnerConnectionFields from './PartnerConnectionFields';
import { ConnectionForm, connectionForm, connectionPayload } from './partnerConnection';
import SecretRefField from './SecretRefField';

interface EditPartnerModalProps {
  partner: DeliveryPartner | null;
  onClose: () => void;
  onDone: () => void;
}

/** A partner's name, DDEX party id, test mode and whether it is in use. */
const EditPartnerModal = ({ partner, onClose, onDone }: EditPartnerModalProps) => {
  const { t } = useI18n();
  const [updatePartner, { isLoading }] = useUpdateDeliveryPartnerMutation();
  const [name, setName] = useState('');
  const [recipientDpid, setRecipientDpid] = useState('');
  const [secretRef, setSecretRef] = useState('');
  const [connection, setConnection] = useState<ConnectionForm>(connectionForm());
  const [isSandbox, setIsSandbox] = useState(true);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (partner) {
      setName(partner.name);
      setRecipientDpid(partner.recipientDpid ?? '');
      setSecretRef(partner.secretRef ?? '');
      setConnection(connectionForm(partner));
      setIsSandbox(partner.isSandbox);
      setIsActive(partner.isActive);
    }
  }, [partner]);

  const save = async () => {
    if (!partner) return;
    try {
      await updatePartner({
        id: partner.id,
        body: {
          name: name.trim(),
          recipientDpid: recipientDpid.trim(),
          secretRef: secretRef.trim(),
          connection: connectionPayload(partner.kind, connection),
          isSandbox,
          isActive,
        },
      }).unwrap();
      toast.success(t('partners.edit.done'));
      onDone();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('partners.edit.error')));
    }
  };

  return (
    <Modal
      isOpen={Boolean(partner)}
      onClose={onClose}
      heading={t('partners.edit.heading', { name: partner?.name ?? '' })}
    >
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Input
          label={t('table.name')}
          value={name}
          required
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          label={t('partners.edit.dpid')}
          value={recipientDpid}
          placeholder="PADPIDA…"
          onChange={(event) => setRecipientDpid(event.target.value)}
        />
        {partner && partner.kind !== 'MANUAL' && (
          <>
            <PartnerConnectionFields
              kind={partner.kind}
              value={connection}
              onChange={setConnection}
            />
            <SecretRefField value={secretRef} onChange={setSecretRef} />
          </>
        )}
        <label className="flex items-start justify-between gap-4">
          <span className="min-w-0">
            <span className="block type-body text-(--ink)">{t('partners.edit.sandbox')}</span>
            <span className="block type-meta">{t('partners.edit.sandbox.hint')}</span>
          </span>
          <Switch
            checked={isSandbox}
            onCheckedChange={setIsSandbox}
            aria-label={t('partners.edit.sandbox')}
          />
        </label>
        <label className="flex items-start justify-between gap-4">
          <span className="min-w-0">
            <span className="block type-body text-(--ink)">{t('partners.edit.active')}</span>
            <span className="block type-meta">{t('partners.edit.active.hint')}</span>
          </span>
          <Switch
            checked={isActive}
            onCheckedChange={setIsActive}
            aria-label={t('partners.edit.active')}
          />
        </label>
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button primary submit isLoading={isLoading}>
            {t('common.save')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default EditPartnerModal;
