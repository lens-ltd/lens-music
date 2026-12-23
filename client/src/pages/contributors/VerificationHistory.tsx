import StatusBadge from '@/components/feedbacks/StatusBadge';
import { useI18n } from '@/i18n/i18n';
import { VerificationRequest } from '@/types/models/verification.types';
import { formatDate } from '@/utils/strings.helper';
import VerificationEvidence from './VerificationEvidence';
import { reasonKey } from './verification.helpers';

/** Asks to verify a contributor, newest first: who asked, the evidence, and how each ended. */
const VerificationHistory = ({ requests }: { requests: VerificationRequest[] }) => {
  const { t } = useI18n();
  return (
    <ol className="flex flex-col divide-y divide-(--line)">
      {requests.map((request) => (
        <li key={request.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge status={request.status} />
            <span className="type-caption text-(--muted)">
              {t('pages.verification.history.asked', {
                name: request.requestedBy?.name ?? t('pages.verification.someone'),
                date: formatDate(request.createdAt, 'DD MMM YYYY'),
              })}
            </span>
          </div>
          <VerificationEvidence request={request} />
          {request.status !== 'PENDING' && (
            <p className="type-body text-(--ink) [overflow-wrap:anywhere]">
              <span className="type-label text-(--muted)">
                {t('pages.verification.history.decided', {
                  name: request.reviewedBy?.name ?? t('pages.verification.someone'),
                  date: formatDate(request.reviewedAt ?? undefined, 'DD MMM YYYY'),
                })}
              </span>{' '}
              {t(reasonKey(request.reasonCode))}
              {request.reasonNote ? `. ${request.reasonNote}` : ''}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
};

export default VerificationHistory;
