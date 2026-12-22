import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import CoverThumb from '@/components/layout/CoverThumb';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import { StatTile, StatTileRow } from '@/components/layout/StatTile';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { useDeliveryColumns } from '@/hooks/delivery/columns.deliveries';
import { useI18n } from '@/i18n/i18n';
import {
  useFetchDeliveriesQuery,
  useFetchTakedownRequestsQuery,
  useGetDeliverySummaryQuery,
} from '@/state/api/apiQuerySlice';
import { DeliveryStatus } from '@/types/models/delivery.types';
import { formatDate, formatNumbers } from '@/utils/strings.helper';
import TakedownDecisionModal, { TakedownDecision } from './TakedownDecisionModal';

const STATUSES: DeliveryStatus[] = [
  'QUEUED',
  'BUILDING',
  'SENDING',
  'SENT',
  'ACKNOWLEDGED',
  'FAILED',
  'CANCELLED',
];
const ALL = 'ALL';

/** Every delivery to a partner, newest first, with what waits for a person on top. */
const DeliveriesPage = () => {
  const { t } = useI18n();
  const can = useCan();
  const canRead = can(PERMISSIONS.READ_DELIVERY);
  const canDecide = can(PERMISSIONS.APPROVE_TAKEDOWN);
  const { deliveryColumns } = useDeliveryColumns();

  // The status filter lives in the address so the dashboard can link to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('status')?.toUpperCase() as DeliveryStatus | undefined;
  const status = requested && STATUSES.includes(requested) ? requested : undefined;
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [decision, setDecision] = useState<TakedownDecision | null>(null);

  const queryOptions = { skip: !canRead, refetchOnMountOrArgChange: true } as const;
  const deliveries = useFetchDeliveriesQuery({ page, size, status }, queryOptions);
  const summary = useGetDeliverySummaryQuery(undefined, queryOptions);
  const takedowns = useFetchTakedownRequestsQuery(undefined, queryOptions);

  if (!canRead) return <Navigate to="/dashboard" replace />;

  const counts = summary.data?.data;
  const requests = takedowns.data?.data ?? [];
  const rows = deliveries.data?.data.rows ?? [];

  const selectStatus = (value: string) => {
    setPage(0);
    setSearchParams(value && value !== ALL ? { status: value } : {}, { replace: true });
  };

  return (
    <UserLayout>
      <PageHeader title={t('nav.delivery')} description={t('pages.delivery.description')} />

      <StatTileRow label={t('pages.delivery.totals')}>
        <StatTile
          label={t('delivery.tile.needsAttention')}
          value={formatNumbers(counts?.needsAttention ?? 0)}
          hint={t('delivery.tile.needsAttention.hint')}
          to="/delivery?status=FAILED"
          isLoading={summary.isLoading}
        />
        <StatTile
          label={t('delivery.tile.waitingForUpload')}
          value={formatNumbers(counts?.waitingForUpload ?? 0)}
          hint={t('delivery.tile.waitingForUpload.hint')}
          to="/delivery?status=SENDING"
          isLoading={summary.isLoading}
        />
        <StatTile
          label={t('delivery.tile.inProgress')}
          value={formatNumbers(counts?.inProgress ?? 0)}
          hint={t('delivery.tile.inProgress.hint')}
          isLoading={summary.isLoading}
        />
        <StatTile
          label={t('delivery.tile.takedownRequests')}
          value={formatNumbers(counts?.takedownRequests ?? 0)}
          hint={t('delivery.tile.takedownRequests.hint')}
          isLoading={summary.isLoading}
        />
      </StatTileRow>

      {requests.length > 0 && (
        <SectionCard
          className="mb-6"
          title={t('takedown.requests.title')}
          description={t('takedown.requests.description')}
        >
          <ul className="flex flex-col">
            {requests.map((request) => (
              <li
                key={request.releaseId}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-(--line-soft) py-3 last:border-b-0"
              >
                <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                  <CoverThumb url={request.coverArtUrl} className="size-10" />
                  <div className="min-w-0">
                    <Link
                      to={`/releases/${request.releaseId}`}
                      className="type-body text-(--ink) underline-offset-4 hover:underline"
                    >
                      {request.title}
                    </Link>
                    <p className="type-meta">
                      {[
                        request.owner?.name,
                        formatDate(request.requestedAt, 'D MMM YYYY'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {request.reason && (
                      <p className="mt-1 type-body text-(--ink) [overflow-wrap:anywhere]">
                        {request.reason}
                      </p>
                    )}
                  </div>
                </div>
                {canDecide && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      onClick={() =>
                        setDecision({
                          releaseId: request.releaseId,
                          title: request.title,
                          reason: request.reason,
                          decision: 'decline',
                        })
                      }
                    >
                      {t('takedown.decline.action')}
                    </Button>
                    <Button
                      danger
                      onClick={() =>
                        setDecision({
                          releaseId: request.releaseId,
                          title: request.title,
                          reason: request.reason,
                          decision: 'approve',
                        })
                      }
                    >
                      {t('takedown.approve.action')}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <div className="mb-3 w-full max-w-56">
        <Combobox
          ariaLabel={t('delivery.filter.status')}
          value={status ?? ALL}
          onChange={selectStatus}
          options={[
            { label: t('delivery.filter.all'), value: ALL },
            ...STATUSES.map((item) => ({
              label: t(`status.${item.toLowerCase()}`),
              value: item,
            })),
          ]}
        />
      </div>

      <Table
        columns={deliveryColumns}
        data={rows}
        page={page}
        size={size}
        totalCount={deliveries.data?.data.totalCount ?? 0}
        totalPages={deliveries.data?.data.totalPages ?? 1}
        setPage={(next) => {
          setPage(next);
          return { type: 'delivery/page' };
        }}
        setSize={(next) => {
          setSize(next);
          setPage(0);
          return { type: 'delivery/size' };
        }}
        isLoading={deliveries.isFetching}
        noDataMessage={t(status ? 'pages.delivery.emptyFiltered' : 'pages.delivery.empty')}
      />

      <TakedownDecisionModal
        request={decision}
        onClose={() => setDecision(null)}
        onDone={() => {
          void takedowns.refetch();
          void summary.refetch();
          void deliveries.refetch();
        }}
      />
    </UserLayout>
  );
};

export default DeliveriesPage;
