import StatusBadge from '@/components/feedbacks/StatusBadge';
import SectionCard from '@/components/layout/SectionCard';
import { useI18n } from '@/i18n/i18n';
import { useGetReleaseHistoryQuery } from '@/state/api/apiQuerySlice';
import { formatDate } from '@/utils/strings.helper';
import { useEffect } from 'react';

interface ReleaseHistorySectionProps {
  releaseId: string;
  /** The release's current status: a change means there is a new step to load. */
  status: string;
}

/** Every status the release went through, newest first: who, when and why. */
const ReleaseHistorySection = ({ releaseId, status }: ReleaseHistorySectionProps) => {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useGetReleaseHistoryQuery(releaseId, {
    refetchOnMountOrArgChange: true,
  });
  useEffect(() => {
    refetch();
  }, [status, refetch]);
  const steps = data?.data ?? [];

  return (
    <SectionCard title={t('pages.releaseHistory.title')}>
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('pages.releaseHistory.loading')}</p>
      ) : isError ? (
        <p className="type-body text-(--muted)">{t('pages.releaseHistory.error')}</p>
      ) : steps.length === 0 ? (
        <p className="type-body text-(--muted)">{t('pages.releaseHistory.empty')}</p>
      ) : (
        <ol className="flex flex-col divide-y divide-(--line)">
          {steps.map((step) => (
            <li key={step.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusBadge status={step.to} />
                <span className="type-caption text-(--muted)">
                  {step.actor?.name ?? t('pages.releaseHistory.lens')}
                  {' · '}
                  {formatDate(step.occurredAt, 'D MMM YYYY, HH:mm')}
                </span>
              </div>
              {step.reasonCode && (
                <p className="type-body text-(--ink)">{t(`pages.review.reason.${step.reasonCode}`)}</p>
              )}
              {step.note && (
                <p className="whitespace-pre-line type-body text-(--ink) [overflow-wrap:anywhere]">
                  {step.note}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
};

export default ReleaseHistorySection;
