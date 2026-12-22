import SectionCard from '@/components/layout/SectionCard';
import { useI18n } from '@/i18n/i18n';
import { useGetReleaseDeliveryBlockersQuery } from '@/state/api/apiQuerySlice';

/**
 * What would stop this release from being delivered once it is approved. It
 * can still be approved: it then waits, approved, until these are settled.
 */
const DeliveryBlockersSection = ({ releaseId }: { releaseId: string }) => {
  const { t } = useI18n();
  const { data, isLoading, isError } = useGetReleaseDeliveryBlockersQuery(
    { releaseId },
    { refetchOnMountOrArgChange: true },
  );
  const blockers = data?.data ?? [];

  return (
    <SectionCard
      title={t('pages.review.delivery.title')}
      description={t('pages.review.delivery.description')}
    >
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('pages.review.delivery.loading')}</p>
      ) : isError ? (
        <p className="type-body text-(--muted)">{t('pages.review.delivery.error')}</p>
      ) : blockers.length === 0 ? (
        <p className="type-body text-(--ink)">{t('pages.review.delivery.ready')}</p>
      ) : (
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          {blockers.map((blocker) => (
            <li
              key={`${blocker.code}:${blocker.message}`}
              className="type-body text-(--ink) [overflow-wrap:anywhere]"
            >
              {blocker.message}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

export default DeliveryBlockersSection;
