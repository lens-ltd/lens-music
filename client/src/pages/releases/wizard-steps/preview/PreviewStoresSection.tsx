import { useEffect } from 'react';
import { motion } from 'framer-motion';
import DashboardSection from '@/pages/dashboard/components/DashboardSection';
import { useFetchReleaseStores } from '@/hooks/releases/release-store.hooks';
import { ReleaseStore } from '@/types/models/releaseStore.types';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import { useI18n } from '@/i18n/i18n';

interface PreviewStoresSectionProps {
  releaseId: string;
  /** Show where the release stands at each store. Off while it is still a draft. */
  showDeliveryStatus?: boolean;
  /** `open` drops the frame and stacks the stores in one column, for a side rail. */
  variant?: 'panel' | 'open';
}

const PreviewStoresSection = ({ releaseId, showDeliveryStatus = false, variant = 'panel' }: PreviewStoresSectionProps) => {
  const { t } = useI18n();
  const { fetchReleaseStores, data, isFetching } = useFetchReleaseStores();

  useEffect(() => {
    if (releaseId) {
      fetchReleaseStores({ releaseId });
    }
  }, [fetchReleaseStores, releaseId]);

  const releaseStores: ReleaseStore[] = data?.data ?? [];

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3, duration: 0.35, ease: 'easeOut' }}
    >
      <DashboardSection title={t('stores.delivery.title')} variant={variant}>
        {isFetching ? (
          <p className="type-body text-(--muted)">{t('stores.delivery.loading')}</p>
        ) : releaseStores.length > 0 ? (
          // One line per store with where the release stands there. No partner
          // names and no delivery vocabulary: this is what the artist reads.
          <ul className={variant === 'open' ? 'flex flex-col' : 'grid grid-cols-1 gap-x-6 sm:grid-cols-2'}>
            {releaseStores.map((releaseStore) => (
              <li
                key={releaseStore.id}
                className="flex items-center justify-between gap-3 border-b border-(--line-soft) py-2"
              >
                <span className="type-body text-(--ink)">
                  {releaseStore.store?.name || t('stores.delivery.unknown')}
                </span>
                {showDeliveryStatus && (
                  <StatusBadge status={releaseStore.deliveryStatus} />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-(--muted)">{t('stores.delivery.empty')}</p>
        )}
      </DashboardSection>
    </motion.article>
  );
};

export default PreviewStoresSection;
