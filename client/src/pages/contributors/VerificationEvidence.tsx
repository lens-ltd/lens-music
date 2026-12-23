import Button from '@/components/inputs/Button';
import ExternalLink from '@/components/ui/ExternalLink';
import { formatBytes } from '@/hooks/delivery/delivery.helpers';
import { useI18n } from '@/i18n/i18n';
import { VerificationFile, VerificationRequest } from '@/types/models/verification.types';
import { apiErrorMessage } from '@/utils/api-error';
import { downloadFile } from '@/utils/download.helper';
import { useState } from 'react';
import { LuDownload } from 'react-icons/lu';
import { toast } from 'sonner';

/** The links, documents and note a requester gave as evidence. */
const VerificationEvidence = ({
  request,
}: {
  request: Pick<VerificationRequest, 'id' | 'links' | 'note' | 'files'>;
}) => {
  const { t } = useI18n();
  const [opening, setOpening] = useState<string | null>(null);

  const open = async (file: VerificationFile) => {
    setOpening(file.id);
    try {
      await downloadFile(`/verification-requests/${request.id}/files/${file.id}`, file.name);
    } catch (error) {
      toast.error(apiErrorMessage(error, t('pages.verification.evidence.downloadFailed')));
    } finally {
      setOpening(null);
    }
  };

  if (request.links.length === 0 && request.files.length === 0 && !request.note) {
    return <p className="type-body text-(--muted)">{t('pages.verification.evidence.none')}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {request.links.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {request.links.map((link) => (
            <li key={link} className="type-body [overflow-wrap:anywhere]">
              <ExternalLink href={link}>{link}</ExternalLink>
            </li>
          ))}
        </ul>
      )}
      {request.files.length > 0 && (
        <ul className="flex flex-col divide-y divide-(--line) rounded-md border border-(--line)">
          {request.files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
              <span className="min-w-0 flex-1 truncate type-body text-(--ink)">{file.name}</span>
              <span className="shrink-0 type-caption text-(--muted)">{formatBytes(file.sizeBytes)}</span>
              <Button
                type="button"
                styled={false}
                icon={LuDownload}
                isLoading={opening === file.id}
                aria-label={t('pages.verification.evidence.download', { name: file.name })}
                onClick={(event) => {
                  event.preventDefault();
                  void open(file);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {request.note && (
        <p className="whitespace-pre-line type-body text-(--ink) [overflow-wrap:anywhere]">
          {request.note}
        </p>
      )}
    </div>
  );
};

export default VerificationEvidence;
