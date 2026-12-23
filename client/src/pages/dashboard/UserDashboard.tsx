import { Link } from 'react-router-dom';
import UserLayout from '@/containers/UserLayout';
import CoverThumb from '@/components/layout/CoverThumb';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import { StatTile, StatTileRow } from '@/components/layout/StatTile';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import { SkeletonLoader } from '@/components/inputs/Loader';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useAppSelector } from '@/state/hooks';
import { useI18n } from '@/i18n/i18n';
import { useGetDashboardSummaryQuery } from '@/state/api/apiQuerySlice';
import ActingAsNotice from '@/components/layout/ActingAsNotice';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useStartRelease } from '@/hooks/releases/useStartRelease';
import {
  DashboardActionItem,
  DashboardRelease,
  DashboardSummary,
} from '@/types/models/dashboard.types';
import { ReleaseStatus } from '@/types/models/release.types';
import {
  capitalizeString,
  formatDate,
  formatNumbers,
} from '@/utils/strings.helper';

import { LuPlus } from 'react-icons/lu';

const DATE_FORMAT = 'D MMM YYYY';

const UserDashboard = () => {
  const { t } = useI18n();
  const can = useCan();
  // The summary is about releases; someone whose roles are elsewhere (a
  // verifier, a user admin) gets a plain welcome and their menu.
  const hasCatalogue = can(PERMISSIONS.READ_RELEASE);
  const { actingAs } = useWorkspace();
  const userName = useAppSelector((state) => state.auth.user?.name);
  const { data, isLoading, isFetching, isError, refetch } =
    useGetDashboardSummaryQuery({ artistId: actingAs?.id }, {
      refetchOnMountOrArgChange: true,
      skip: !hasCatalogue,
    });
  const summary = data?.data;
  const { startRelease } = useStartRelease();
  const createRelease = () => void startRelease();
  const canCreate = can(PERMISSIONS.CREATE_RELEASE);

  if (!hasCatalogue) {
    return (
      <UserLayout>
        <PageHeader
          title={t('dashboard.welcome.title', { name: userName ?? '' })}
          description={t('dashboard.welcome.description')}
        />
      </UserLayout>
    );
  }

  if (isLoading) {
    return (
      <UserLayout>
        <DashboardSkeleton />
      </UserLayout>
    );
  }

  if (isError || !summary) {
    return (
      <UserLayout>
        <PageHeader title={t('nav.homePage')} />
        <section className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="type-body text-(--muted)">{t('dashboard.error')}</p>
          <Button onClick={() => refetch()} isLoading={isFetching}>
            {t('common.tryAgain')}
          </Button>
        </section>
      </UserLayout>
    );
  }

  const isPlatform = summary.scope === 'platform';

  // Someone with nothing yet sees the way in, not a page of zeros.
  if (!isPlatform && !actingAs && summary.totals.releases === 0) {
    return (
      <UserLayout>
        <FirstRun onCreateRelease={createRelease} canCreate={canCreate} />
      </UserLayout>
    );
  }

  const inReview =
    summary.reviewQueue?.count ??
    summary.releasePipeline.find((item) => item.status === ReleaseStatus.REVIEW)
      ?.count ??
    0;

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.homePage')}
        description={t(
          isPlatform ? 'dashboard.description.platform' : 'dashboard.description.own',
        )}
        action={
          canCreate ? (
            <Button primary icon={LuPlus} onClick={createRelease}>
              {t('pages.releases.create')}
            </Button>
          ) : undefined
        }
      />
      <ActingAsNotice />

      <StatTileRow label={t('dashboard.totals')}>
        <StatTile
          label={t('dashboard.tile.releases')}
          value={formatNumbers(summary.totals.releases)}
          hint={t('dashboard.tile.tracks', {
            count: formatNumbers(summary.totals.tracks),
          })}
          to="/releases"
        />
        <StatTile
          label={t('status.review')}
          value={formatNumbers(inReview)}
          hint={t(
            isPlatform ? 'dashboard.tile.reviewHint.platform' : 'dashboard.tile.reviewHint.own',
          )}
          to={isPlatform ? '/releases/review' : '/releases?status=REVIEW'}
        />
        <StatTile
          label={t('status.live')}
          value={formatNumbers(summary.totals.liveReleases)}
          hint={t('dashboard.tile.liveHint')}
          to="/releases?status=LIVE"
        />
        <StatTile
          label={t('dashboard.tile.upcoming')}
          value={formatNumbers(summary.totals.upcomingReleases)}
          hint={t('dashboard.tile.upcomingHint')}
        />
      </StatTileRow>

      <div className="grid gap-4 lg:grid-cols-2">
        {isPlatform && summary.reviewQueue ? (
          <ReviewQueue queue={summary.reviewQueue} />
        ) : (
          <ActionQueue items={summary.actionItems} />
        )}
        {isPlatform && summary.deliveryQueue && can(PERMISSIONS.READ_DELIVERY) && (
          <DeliveryQueue queue={summary.deliveryQueue} />
        )}
        <StatusBreakdown summary={summary} />
        {isPlatform && summary.actionItems.length > 0 && (
          <ActionQueue items={summary.actionItems} />
        )}
      </div>

      <RecentReleases releases={summary.recentReleases} />
    </UserLayout>
  );
};

const EmptyLine = ({ children }: { children: React.ReactNode }) => (
  <p className="py-6 text-center type-body text-(--muted)">{children}</p>
);

const rowLinkClass =
  'flex items-start justify-between gap-4 rounded-md px-2 py-2.5 -mx-2 transition-colors duration-(--dur-state) hover:bg-(--surface)';

const DeliveryQueue = ({
  queue,
}: {
  queue: NonNullable<DashboardSummary['deliveryQueue']>;
}) => {
  const { t } = useI18n();
  const lines: Array<[string, number, string]> = [
    ['delivery.tile.needsAttention', queue.needsAttention, '/delivery?status=FAILED'],
    ['delivery.tile.waitingForUpload', queue.waitingForUpload, '/delivery?status=SENDING'],
    ['delivery.tile.inProgress', queue.inProgress, '/delivery'],
    ['delivery.tile.takedownRequests', queue.takedownRequests, '/delivery'],
  ];
  return (
    <SectionCard
      title={t('dashboard.deliveryQueue.title')}
      description={t('dashboard.deliveryQueue.description')}
      action={<Button route="/delivery">{t('dashboard.deliveryQueue.open')}</Button>}
    >
      <ul className="flex flex-col">
        {lines.map(([key, count, to]) => (
          <li key={key}>
            <Link to={to} className={rowLinkClass}>
              <span className="type-body text-(--ink)">{t(key)}</span>
              <span className="type-body text-(--ink) tabular-nums">
                {formatNumbers(count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

const ReviewQueue = ({
  queue,
}: {
  queue: NonNullable<DashboardSummary['reviewQueue']>;
}) => {
  const { t } = useI18n();
  return (
    <SectionCard
      title={t('dashboard.reviewQueue.title')}
      description={t('dashboard.reviewQueue.description')}
      action={
        queue.count > 0 ? (
          <Button route="/releases/review">{t('dashboard.reviewQueue.open')}</Button>
        ) : undefined
      }
    >
      {queue.items.length === 0 ? (
        <EmptyLine>{t('dashboard.reviewQueue.empty')}</EmptyLine>
      ) : (
        <ul className="flex flex-col">
          {queue.items.map((item) => (
            <li key={item.releaseId}>
              <Link to={`/releases/${item.releaseId}/review`} className={rowLinkClass}>
                <span className="min-w-0">
                  <span className="block truncate type-body text-(--ink)">
                    {item.releaseTitle}
                  </span>
                  {item.submittedByName && (
                    <span className="block truncate type-meta">
                      {item.submittedByName}
                    </span>
                  )}
                </span>
                <time className="shrink-0 type-meta" dateTime={item.submittedAt}>
                  {formatDate(item.submittedAt, DATE_FORMAT)}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

const ActionQueue = ({ items }: { items: DashboardActionItem[] }) => {
  const { t } = useI18n();
  return (
    <SectionCard
      title={t('dashboard.attention.title')}
      description={t('dashboard.attention.description')}
    >
      {items.length === 0 ? (
        <EmptyLine>{t('dashboard.attention.empty')}</EmptyLine>
      ) : (
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={
                  item.kind === 'REVIEW_FEEDBACK'
                    ? `/releases/${item.releaseId}/wizard`
                    : `/releases/${item.releaseId}`
                }
                className={rowLinkClass}
              >
                <span className="min-w-0">
                  <span className="block truncate type-body text-(--ink)">
                    {item.releaseTitle}
                  </span>
                  <span className="line-clamp-2 type-meta">
                    {item.kind === 'REVIEW_FEEDBACK'
                      ? `${t('dashboard.attention.changes')}: ${item.message}`
                      : t('dashboard.attention.deliveryFailed')}
                  </span>
                </span>
                <time className="shrink-0 type-meta" dateTime={item.updatedAt}>
                  {formatDate(item.updatedAt, DATE_FORMAT)}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

const StatusBreakdown = ({ summary }: { summary: DashboardSummary }) => {
  const { t } = useI18n();
  const rows = summary.releasePipeline.filter((item) => item.count > 0);
  return (
    <SectionCard
      title={t('dashboard.byStatus.title')}
      description={t('dashboard.byStatus.description')}
    >
      {rows.length === 0 ? (
        <EmptyLine>{t('dashboard.byStatus.empty')}</EmptyLine>
      ) : (
        <ul className="flex flex-col">
          {rows.map((item) => (
            <li key={item.status}>
              <Link
                to={`/releases?status=${item.status}`}
                className={`${rowLinkClass} items-center`}
              >
                <StatusBadge status={item.status} />
                <span className="type-body tabular-nums text-(--ink)">
                  {formatNumbers(item.count)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

const RecentReleases = ({ releases }: { releases: DashboardRelease[] }) => {
  const { t } = useI18n();
  return (
    <section className="mt-8" aria-labelledby="recent-releases">
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id="recent-releases" className="type-card-title text-(--ink)">
          {t('dashboard.recent.title')}
        </h2>
        <Link
          to="/releases"
          className="type-body text-(--signal) underline-offset-4 hover:underline"
        >
          {t('dashboard.recent.all')}
        </Link>
      </header>
      {releases.length === 0 ? (
        <EmptyLine>{t('dashboard.recent.empty')}</EmptyLine>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('dashboard.recent.release')}</TableHead>
                <TableHead>{t('dashboard.recent.type')}</TableHead>
                <TableHead>{t('dashboard.recent.date')}</TableHead>
                <TableHead>{t('dashboard.recent.tracks')}</TableHead>
                <TableHead>{t('dashboard.recent.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {releases.map((release) => (
                <TableRow key={release.id}>
                  <TableCell>
                    <Link
                      to={`/releases/${release.id}`}
                      className="flex min-w-40 items-center gap-3 text-(--ink) underline-offset-4 hover:underline"
                    >
                      <CoverThumb url={release.coverArtUrl} />
                      <span className="truncate">{release.title || t('wizard.untitled')}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    {release.type ? capitalizeString(release.type) : '—'}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {release.digitalReleaseDate
                      ? formatDate(release.digitalReleaseDate, DATE_FORMAT)
                      : t('dashboard.recent.noDate')}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatNumbers(release.trackCount)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={release.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
};

const FIRST_RUN_STEPS = ['music', 'details', 'review'] as const;

const FirstRun = ({
  onCreateRelease,
  canCreate,
}: {
  onCreateRelease: () => void;
  canCreate: boolean;
}) => {
  const { t } = useI18n();
  return (
    <section className="mx-auto max-w-[560px] py-10 sm:py-16">
      <h1 className="type-page-title text-(--ink)">{t('dashboard.first.title')}</h1>
      <p className="mt-2 type-body text-(--muted)">{t('dashboard.first.intro')}</p>
      <ol className="mt-6 flex list-decimal flex-col gap-3 pl-5 type-body text-(--ink) marker:text-(--muted)">
        {FIRST_RUN_STEPS.map((step) => (
          <li key={step} className="pl-1">
            {t(`dashboard.first.${step}`)}
            <span className="block type-meta">
              {t(`dashboard.first.${step}Hint`)}
            </span>
          </li>
        ))}
      </ol>
      {canCreate && (
        <Button primary icon={LuPlus} onClick={onCreateRelease} className="mt-8">
          {t('dashboard.first.action')}
        </Button>
      )}
    </section>
  );
};

const DashboardSkeleton = () => (
  <div aria-busy="true">
    <div className="mb-6 flex flex-col gap-2">
      <SkeletonLoader type="text" width="8rem" />
      <SkeletonLoader type="text" width="18rem" />
    </div>
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="h-24 animate-pulse rounded-md bg-(--surface)" />
      ))}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="h-56 animate-pulse rounded-md bg-(--surface)" />
      <div className="h-56 animate-pulse rounded-md bg-(--surface)" />
    </div>
  </div>
);

export default UserDashboard;
