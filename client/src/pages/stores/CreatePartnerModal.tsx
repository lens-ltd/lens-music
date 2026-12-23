import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Select from '@/components/inputs/Select';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useCreateDeliveryPartnerMutation } from '@/state/api/apiMutationSlice';
import { DeliveryPartnerKind } from '@/types/models/delivery.types';
import { apiErrorMessage } from '@/utils/api-error';
import SecretRefField from './SecretRefField';

const KINDS: DeliveryPartnerKind[] = ['DDEX_SFTP', 'REST', 'MANUAL'];

const toSlug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

interface CreatePartnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDone: () => void;
}

/** Adds a delivery partner, always in test mode. No credential is asked for or sent. */
const CreatePartnerModal = ({ isOpen, onClose, onDone }: CreatePartnerModalProps) => {
  const { t } = useI18n();
  const [createPartner, { isLoading }] = useCreateDeliveryPartnerMutation();
  const [name, setName] = useState('');
  // Follows the name until someone types their own.
  const [typedSlug, setTypedSlug] = useState<string | null>(null);
  const [kind, setKind] = useState<DeliveryPartnerKind>('DDEX_SFTP');
  const [recipientDpid, setRecipientDpid] = useState('');
  const [secretRef, setSecretRef] = useState('');
  const slug = typedSlug ?? toSlug(name);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setTypedSlug(null);
    setKind('DDEX_SFTP');
    setRecipientDpid('');
    setSecretRef('');
  }, [isOpen]);

  const save = async () => {
    try {
      await createPartner({
        name: name.trim(),
        slug: slug.trim(),
        kind,
        recipientDpid: recipientDpid.trim() || undefined,
        secretRef: kind === 'MANUAL' ? undefined : secretRef.trim() || undefined,
      }).unwrap();
      toast.success(t('partners.create.done'));
      onDone();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('partners.create.error')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('partners.create.heading')}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <p className="type-meta">{t('partners.create.hint')}</p>
        <Input
          label={t('table.name')}
          value={name}
          required
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex flex-col gap-1">
          <Input
            label={t('partners.create.slug')}
            value={slug}
            required
            onChange={(event) => setTypedSlug(event.target.value)}
          />
          <p className="type-meta">{t('partners.create.slug.hint')}</p>
        </div>
        <Select
          label={t('partners.kind')}
          value={kind}
          required
          options={KINDS.map((value) => ({
            value,
            label: t(`partners.kind.${value.toLowerCase()}`),
          }))}
          onChange={(value) => setKind(value as DeliveryPartnerKind)}
        />
        <Input
          label={t('partners.edit.dpid')}
          value={recipientDpid}
          placeholder="PADPIDA…"
          onChange={(event) => setRecipientDpid(event.target.value)}
        />
        {kind !== 'MANUAL' && <SecretRefField value={secretRef} onChange={setSecretRef} />}
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button primary submit isLoading={isLoading} disabled={name.trim().length < 2 || !slug}>
            {t('partners.create')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default CreatePartnerModal;
