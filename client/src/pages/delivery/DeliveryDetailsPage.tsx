import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { LuDownload } from 'react-icons/lu';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import CoverThumb from '@/components/layout/CoverThumb';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import ExternalLink from '@/components/ui/ExternalLink';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import {
  downloadDeliveryPackage,
  formatBytes,
} from '@/hooks/delivery/delivery.helpers';
import { useI18n } from '@/i18n/i18n';
import {
  useCancelDeliveryMutation,
  useMarkDeliverySentMutation,
  useRetryDeliveryMutation,
} from '@/state/api/apiMutationSlice';
import { useGetDeliveryQuery } from '@/state/api/apiQuerySlice';
import { DeliveryDetail, DeliveryEventItem } from '@/types/models/delivery.types';
import { apiErrorMessage } from '@/utils/api-error';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import RecordDeliveryResultModal from './RecordDeliveryResultModal';

const DATE_TIME = 'D MMM YYYY, HH:mm';

/** One delivery: what was sent, to whom, what came back, and what to do next. */
const DeliveryDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const canRead = can(PERMISSIONS.READ_DELIVERY);
  const canManage = can(PERMISSIONS.MANAGE_DELIVERY);

  const { data, isLoading, isError, error, refetch } = useGetDeliveryQuery(
    { id: id ?? '' },
    { skip: !id || !canRead, refetchOnMountOrArgChange: true },
  );
  const [retryDelivery, retrying] = useRetryDeliveryMutation();
  const [cancelDelivery, cancelling] = useCancelDeliveryMutation();
  const [markSent, marking] = useMarkDeliverySentMutation();
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  if (!canRead) return <Navigate to="/dashboard" replace />;

  const crumb = { label: t('nav.delivery'), to: '/delivery' };
  const delivery: DeliveryDetail | undefined = data?.data;

  if (isLoading) {
    return (
      <UserLayout breadcrumb={[crumb]}>
        <PageHeader title="" isLoading />
      </UserLayout>
    );
  }

  if (isError || !delivery) {
    return (
      <UserLayout breadcrumb={[crumb, { label: t('pages.delivery.details.fallbackTitle') }]}>
        <PageHeader title={t('pages.delivery.details.fallbackTitle')} />
        <SectionCard>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="type-body text-(--muted)">
              {apiErrorMessage(error, t('pages.delivery.details.notFound'))}
            </p>
            <Button route="/delivery">{t('pages.delivery.details.back')}</Button>
          </div>
        </SectionCard>
      </UserLayout>
    );
  }

  const run = async (
    action: () => Promise<unknown>,
    doneKey: string,
    errorKey: string,
  ) => {
    try {
      await action();
      toast.success(t(doneKey));
      await refetch();
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t(errorKey)));
    }
  };

  const download = async () => {
    setIsDownloading(true);
    try {
      await downloadDeliveryPackage(delivery.id, `${delivery.batchId ?? delivery.id}.zip`);
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('delivery.download.error')));
    } finally {
      setIsDownloading(false);
    }
  };

  const manual = delivery.partner.kind === 'MANUAL';
  const waitingForUpload = manual && delivery.status === 'SENDING';
  const canRetry = delivery.status === 'FAILED';
  // A manual package waiting for upload has not gone anywhere: it can still
  // be cancelled, or built again when the stored package is gone or out of date.
  const canCancel =
    ['QUEUED', 'BUILDING', 'FAILED'].includes(delivery.status) || waitingForUpload;
  const canRecord = ['SENT', 'ACKNOWLEDGED'].includes(delivery.status);
  const title = delivery.release?.title || t('delivery.unknownRelease');
  const typeLabel = t(`delivery.type.${delivery.type.toLowerCase()}`);

  const facts: Array<[string, React.ReactNode]> = [
    [
      t('delivery.partner'),
      <>
        {delivery.partner.name}
        {delivery.partner.isSandbox && (
          <span className="text-(--muted)"> · {t('delivery.sandbox')}</span>
        )}
      </>,
    ],
    [t('table.type'), typeLabel],
    [t('delivery.attempt'), delivery.attempt],
    [t('delivery.requestedBy'), delivery.requestedBy?.name],
    [t('delivery.queuedAt'), delivery.queuedAt && formatDate(delivery.queuedAt, DATE_TIME)],
    [t('delivery.sentAt'), delivery.sentAt && formatDate(delivery.sentAt, DATE_TIME)],
    [
      t('delivery.acknowledgedAt'),
      delivery.acknowledgedAt && formatDate(delivery.acknowledgedAt, DATE_TIME),
    ],
    [t('pages.releaseDetails.upc'), delivery.release?.upc],
    [t('delivery.batchId'), delivery.batchId],
    [t('delivery.messageId'), delivery.messageId],
    [
      t('delivery.package'),
      delivery.hasPackage ? formatBytes(delivery.packageSizeBytes) : undefined,
    ],
  ];

  return (
    <UserLayout breadcrumb={[crumb, { label: title }]}>
      <PageHeader
        title={title}
        meta={<StatusBadge status={delivery.status} />}
        description={t('pages.delivery.details.description', {
          type: typeLabel,
          partner: delivery.partner.name,
        })}
        action={
          canManage ? (
            <>
              {canCancel && (
                <Button
                  isLoading={cancelling.isLoading}
                  onClick={() =>
                    void run(
                      () => cancelDelivery({ id: delivery.id }).unwrap(),
                      'delivery.cancel.done',
                      'delivery.cancel.error',
                    )
                  }
                >
                  {t('delivery.cancel.action')}
                </Button>
              )}
              {waitingForUpload && (
                <Button
                  isLoading={retrying.isLoading}
                  onClick={() =>
                    void run(
                      () => retryDelivery({ id: delivery.id }).unwrap(),
                      'delivery.retry.done',
                      'delivery.retry.error',
                    )
                  }
                >
                  {t('delivery.rebuild.action')}
                </Button>
              )}
              {delivery.hasPackage && (
                <Button
                  icon={LuDownload}
                  isLoading={isDownloading}
                  onClick={() => void download()}
                >
                  {t('delivery.download.action')}
                </Button>
              )}
              {canRecord && (
                <Button primary onClick={() => setIsRecording(true)}>
                  {t('delivery.record.open')}
                </Button>
              )}
              {waitingForUpload && (
                <Button
                  primary
                  isLoading={marking.isLoading}
                  onClick={() =>
                    void run(
                      () => markSent({ id: delivery.id }).unwrap(),
                      'delivery.markSent.done',
                      'delivery.markSent.error',
                    )
                  }
                >
                  {t('delivery.markSent.action')}
                </Button>
              )}
              {canRetry && (
                <Button
                  primary
                  isLoading={retrying.isLoading}
                  onClick={() =>
                    void run(
                      () => retryDelivery({ id: delivery.id }).unwrap(),
                      'delivery.retry.done',
                      'delivery.retry.error',
                    )
                  }
                >
                  {t('delivery.retry.action')}
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {delivery.status === 'FAILED' && delivery.error && (
            <aside className="rounded-md bg-(--danger-soft) px-4 py-3" role="alert">
              <h2 className="type-body text-(--ink)">
                {delivery.error.stage
                  ? t('delivery.failed.at', { stage: capitalizeString(delivery.error.stage) })
                  : t('delivery.failed.title')}
              </h2>
              <p className="mt-1 type-body text-(--ink) [overflow-wrap:anywhere]">
                {delivery.error.message}
              </p>
              <ErrorDetails details={delivery.error.details} />
            </aside>
          )}

          {waitingForUpload && (
            <aside className="rounded-md bg-(--surface) px-4 py-3">
              <h2 className="type-body text-(--ink)">{t('delivery.manual.title')}</h2>
              <p className="mt-1 type-body text-(--muted)">
                {t(
                  delivery.type === 'TAKEDOWN'
                    ? 'delivery.manual.body.takedown'
                    : 'delivery.manual.body',
                  { partner: delivery.partner.name },
                )}
              </p>
            </aside>
          )}

          <SectionCard
            title={t('delivery.stores')}
            description={t('delivery.stores.description')}
          >
            {delivery.stores.length === 0 ? (
              <p className="type-body text-(--muted)">{t('delivery.stores.empty')}</p>
            ) : (
              <ul className="flex flex-col">
                {delivery.stores.map((store) => (
                  <li
                    key={store.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-(--line-soft) py-2 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="type-body text-(--ink)">{store.name}</p>
                      {store.message && store.message !== delivery.error?.message && (
                        <p className="type-meta [overflow-wrap:anywhere]">{store.message}</p>
                      )}
                      {!store.isCurrent && (
                        <p className="type-meta">{t('delivery.stores.superseded')}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {store.storeUrl && (
                        <ExternalLink href={store.storeUrl} className="type-body">
                          {t('delivery.stores.open')}
                        </ExternalLink>
                      )}
                      <StatusBadge status={store.deliveryStatus} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title={t('delivery.timeline')}>
            {delivery.events.length === 0 ? (
              <p className="type-body text-(--muted)">{t('delivery.timeline.empty')}</p>
            ) : (
              <ol className="flex flex-col">
                {[...delivery.events].reverse().map((event) => (
                  <TimelineEvent key={event.id} event={event} />
                ))}
              </ol>
            )}
          </SectionCard>
        </div>

        <SectionCard title={t('pages.delivery.details.facts')}>
          {delivery.release && (
            <Link
              to={`/releases/${delivery.release.id}`}
              className="mb-4 flex items-center gap-3 rounded-md px-2 py-2 -mx-2 transition-colors duration-(--dur-state) hover:bg-(--surface)"
            >
              <CoverThumb url={delivery.release.coverArtUrl} className="size-10" />
              <span className="min-w-0">
                <span className="block truncate type-body text-(--ink)">
                  {delivery.release.title}
                </span>
                <span className="block type-meta">{t('pages.delivery.details.openRelease')}</span>
              </span>
            </Link>
          )}
          <dl className="flex flex-col gap-2.5">
            {facts
              .filter(([, value]) => value !== undefined && value !== null && value !== '')
              .map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="shrink-0 type-meta">{label}</dt>
                  <dd className="min-w-0 text-right type-body text-(--ink) [overflow-wrap:anywhere]">
                    {value}
                  </dd>
                </div>
              ))}
          </dl>
        </SectionCard>
      </div>

      <RecordDeliveryResultModal
        delivery={delivery}
        isOpen={isRecording}
        onClose={() => setIsRecording(false)}
        onDone={() => void refetch()}
      />
    </UserLayout>
  );
};

/** What the failure carried besides its message: a list of reasons, or key and value pairs. */
const ErrorDetails = ({ details }: { details: unknown }) => {
  if (!details) return null;
  const lines: string[] = Array.isArray(details)
    ? details.map((item) =>
        typeof item === 'string'
          ? item
          : String((item as { message?: string })?.message ?? JSON.stringify(item)),
      )
    : typeof details === 'object'
      ? Object.entries(details as Record<string, unknown>).map(
          ([key, value]) =>
            `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`,
        )
      : [String(details)];
  if (lines.length === 0) return null;
  return (
    <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
      {lines.slice(0, 20).map((line, index) => (
        <li key={index} className="type-meta text-(--ink) [overflow-wrap:anywhere]">
          {line}
        </li>
      ))}
    </ul>
  );
};

const TimelineEvent = ({ event }: { event: DeliveryEventItem }) => {
  const { t } = useI18n();
  const key = `delivery.event.${event.kind.toLowerCase()}`;
  const label = t(key);
  const by =
    event.actor?.name ??
    (event.source === 'ADMIN' ? undefined : t(`delivery.source.${event.source.toLowerCase()}`));
  return (
    <li className="border-b border-(--line-soft) py-2.5 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="type-body text-(--ink)">
          {label === key ? capitalizeString(event.kind) : label}
          {event.store && <span className="text-(--muted)"> · {event.store.name}</span>}
        </p>
        <p className="type-meta whitespace-nowrap">
          {[formatDate(event.occurredAt, DATE_TIME), by].filter(Boolean).join(' · ')}
        </p>
      </div>
      {event.message && event.message !== label && (
        <p className="mt-0.5 type-meta [overflow-wrap:anywhere]">{event.message}</p>
      )}
    </li>
  );
};

export default DeliveryDetailsPage;
