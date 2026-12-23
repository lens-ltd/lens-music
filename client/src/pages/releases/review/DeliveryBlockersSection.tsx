import SectionCard from '@/components/layout/SectionCard';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useI18n } from '@/i18n/i18n';
import { Link } from 'react-router-dom';
import { useGetReleaseDeliveryBlockersQuery } from '@/state/api/apiQuerySlice';

/**
 * What stands between this release and the stores. An unverified primary
 * artist stops approval itself; the rest stops delivery, so the release can
 * still be approved and then waits until those are settled.
 */
const DeliveryBlockersSection = ({ releaseId }: { releaseId: string }) => {
  const { t } = useI18n();
  const canVerify = useCan()(PERMISSIONS.VERIFY_CONTRIBUTOR);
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
              {blocker.code === 'artist.unverified' && (
                <>
                  {'. '}
                  {t('pages.review.delivery.artistUnverified')}
                  {canVerify && (
                    <>
                      {' '}
                      <Link
                        to="/contributors/verification"
                        className="text-(--signal) underline-offset-4 hover:underline"
                      >
                        {t('pages.review.delivery.openVerification')}
                      </Link>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

export default DeliveryBlockersSection;
