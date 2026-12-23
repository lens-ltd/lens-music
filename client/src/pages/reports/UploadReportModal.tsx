import { useEffect, useRef, useState } from 'react';
import { LuPaperclip } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { formatBytes } from '@/hooks/delivery/delivery.helpers';
import { useI18n } from '@/i18n/i18n';
import { useUploadReportMutation } from '@/state/api/apiMutationSlice';
import { useFetchReportPartnersQuery } from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';

const MAX_BYTES = 100 * 1024 * 1024;

interface UploadReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Sends in a partner's sales report, then opens it. */
const UploadReportModal = ({ isOpen, onClose }: UploadReportModalProps) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [partnerId, setPartnerId] = useState('');
  const partners = useFetchReportPartnersQuery(undefined, { skip: !isOpen });
  const [upload, { isLoading }] = useUploadReportMutation();
  const isTooLarge = Boolean(file && file.size > MAX_BYTES);

  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setPartnerId('');
    }
  }, [isOpen]);

  const save = async () => {
    if (!file) return;
    try {
      const { data } = await upload({ file, partnerId }).unwrap();
      onClose();
      navigate(`/reports/${data.id}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, t('reports.upload.error')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('reports.upload.heading')}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Select
          label={t('delivery.partner')}
          value={partnerId}
          required
          placeholder={t('reports.upload.choosePartner')}
          options={(partners.data?.data ?? []).map(({ id, name }) => ({ value: id, label: name }))}
          onChange={setPartnerId}
        />
        <div className="flex flex-col items-start gap-2">
          <p className="type-meta">{t('reports.upload.hint')}</p>
          <input
            ref={input}
            type="file"
            hidden
            accept=".tsv,.txt,.gz"
            aria-label={t('reports.upload.choose')}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
          <Button
            type="button"
            icon={LuPaperclip}
            onClick={(event) => {
              event.preventDefault();
              input.current?.click();
            }}
          >
            {t(file ? 'reports.upload.change' : 'reports.upload.choose')}
          </Button>
          {file && (
            <p className="type-body text-(--ink) [overflow-wrap:anywhere]">
              {file.name} <span className="text-(--muted)">({formatBytes(file.size)})</span>
            </p>
          )}
          {isTooLarge && (
            <p role="alert" className="type-caption text-(--danger)">
              {t('reports.upload.tooLarge')}
            </p>
          )}
        </div>
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button primary submit isLoading={isLoading} disabled={!file || !partnerId || isTooLarge}>
            {t('reports.upload.action')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default UploadReportModal;
