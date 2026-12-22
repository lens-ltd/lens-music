import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import ExternalLink from '@/components/ui/ExternalLink';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useI18n } from '@/i18n/i18n';
import { useDeliverReleaseMutation } from '@/state/api/apiMutationSlice';
import { useGetReleaseDeliveryQuery } from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';
import { formatDate } from '@/utils/strings.helper';
import RequestTakedownModal from './RequestTakedownModal';

interface ReleaseDeliveryPanelProps {
  releaseId: string;
  title: string;
  /** Called after something here changed the release itself. */
  onChanged?: () => void;
}

const DELIVERABLE = ['APPROVED', 'DELIVERING', 'DELIVERED', 'LIVE'];

/**
 * Where a submitted release stands at each store: Queued, Processing, Live
 * with a link, or Needs attention. No partner names and no delivery terms for
 * the owner; staff also get the deliveries behind the lines.
 */
const ReleaseDeliveryPanel = ({ releaseId, title, onChanged }: ReleaseDeliveryPanelProps) => {
  const { t } = useI18n();
  const can = useCan();
  const { data, isLoading, refetch } = useGetReleaseDeliveryQuery(
    { releaseId },
    { refetchOnMountOrArgChange: true },
  );
  const [deliverRelease, delivering] = useDeliverReleaseMutation();
  const [isRequesting, setIsRequesting] = useState(false);

  const view = data?.data;
  const canSeeDeliveries = can(PERMISSIONS.READ_DELIVERY);
  const canDeliver =
    can(PERMISSIONS.MANAGE_DELIVERY) && DELIVERABLE.includes(view?.releaseStatus ?? '');

  const refresh = () => {
    void refetch();
    onChanged?.();
  };

  const deliver = async () => {
    try {
      const result = await deliverRelease({ releaseId }).unwrap();
      toast.success(
        t(result?.data?.length ? 'delivery.deliver.done' : 'delivery.deliver.nothing'),
      );
      refresh();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('delivery.deliver.error')));
    }
  };

  return (
    <section>
      <h2 className="type-card-title text-(--ink)">{t('stores.delivery.title')}</h2>
      {isLoading ? (
        <p className="mt-4 type-body text-(--muted)">{t('stores.delivery.loading')}</p>
      ) : !view || view.stores.length === 0 ? (
        <p className="mt-4 type-body text-(--muted)">{t('stores.delivery.empty')}</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {view.stores.map((store) => (
            <li key={store.storeId} className="border-b border-(--line-soft) py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate type-body text-(--ink)">{store.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {store.storeUrl && (
                    <ExternalLink href={store.storeUrl} className="type-body">
                      {t('stores.delivery.listen')}
                    </ExternalLink>
                  )}
                  <StatusBadge status={store.state} />
                </span>
              </div>
              {store.message && (
                <p className="mt-0.5 type-meta [overflow-wrap:anywhere]">{store.message}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {view?.takedown.awaitingDecision && (
        <p className="mt-4 rounded-md bg-(--warning-soft) px-3 py-2 type-body text-(--ink)">
          {t('takedown.pending', {
            date: view.takedown.requestedAt
              ? formatDate(view.takedown.requestedAt, 'D MMM YYYY')
              : '',
          })}
        </p>
      )}

      {view?.takedown.canRequest && can(PERMISSIONS.REQUEST_TAKEDOWN) && (
        <div className="mt-4">
          <Button onClick={() => setIsRequesting(true)}>{t('takedown.request.open')}</Button>
        </div>
      )}

      {canSeeDeliveries && view?.deliveries && (
        <div className="mt-6 border-t border-(--line) pt-6">
          <header className="flex items-center justify-between gap-3">
            <h2 className="type-card-title text-(--ink)">{t('nav.delivery')}</h2>
            {canDeliver && (
              <Button size="sm" isLoading={delivering.isLoading} onClick={() => void deliver()}>
                {t(
                  view.releaseStatus === 'APPROVED'
                    ? 'delivery.deliver.action'
                    : 'delivery.deliver.again',
                )}
              </Button>
            )}
          </header>
          {view.deliveries.length === 0 ? (
            <p className="mt-2 type-body text-(--muted)">{t('delivery.release.none')}</p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {view.deliveries.map((delivery) => (
                <li key={delivery.id} className="border-b border-(--line-soft) py-2">
                  <Link
                    to={`/delivery/${delivery.id}`}
                    className="flex items-center justify-between gap-3 underline-offset-4 hover:underline"
                  >
                    <span className="min-w-0">
                      <span className="block truncate type-body text-(--ink)">
                        {t(`delivery.type.${delivery.type.toLowerCase()}`)} ·{' '}
                        {delivery.partnerName}
                      </span>
                      <span className="block type-meta">
                        {formatDate(delivery.createdAt, 'D MMM YYYY, HH:mm')}
                      </span>
                    </span>
                    <StatusBadge status={delivery.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <RequestTakedownModal
        releaseId={releaseId}
        title={title}
        isOpen={isRequesting}
        onClose={() => setIsRequesting(false)}
        onDone={refresh}
      />
    </section>
  );
};

export default ReleaseDeliveryPanel;
