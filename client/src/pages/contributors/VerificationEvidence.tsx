import ExternalLink from '@/components/ui/ExternalLink';
import { useI18n } from '@/i18n/i18n';
import { VerificationRequest } from '@/types/models/verification.types';

/** The links and note a requester gave as evidence. */
const VerificationEvidence = ({ request }: { request: Pick<VerificationRequest, 'links' | 'note'> }) => {
  const { t } = useI18n();
  if (request.links.length === 0 && !request.note) {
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
      {request.note && (
        <p className="whitespace-pre-line type-body text-(--ink) [overflow-wrap:anywhere]">
          {request.note}
        </p>
      )}
    </div>
  );
};

export default VerificationEvidence;
