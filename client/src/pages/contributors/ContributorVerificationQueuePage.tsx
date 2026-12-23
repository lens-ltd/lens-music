import StatusBadge from '@/components/feedbacks/StatusBadge';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import Table from '@/components/table/Table';
import UserLayout from '@/containers/UserLayout';
import { usePagination } from '@/hooks/common/pagination.hooks';
import { useI18n } from '@/i18n/i18n';
import {
  useFetchVerificationQueueQuery,
  useGetVerificationReasonsQuery,
} from '@/state/api/apiQuerySlice';
import { useAppSelector } from '@/state/hooks';
import {
  VerificationQueueRow,
  VerificationRequestStatus,
} from '@/types/models/verification.types';
import { formatDate } from '@/utils/strings.helper';
import { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { heldByMe, heldByOther } from './verification.helpers';

const STATUSES: VerificationRequestStatus[] = ['PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'CLOSED'];

/** The verifiers' queue: asks to verify a contributor, oldest first. */
const ContributorVerificationQueuePage = () => {
  const { t } = useI18n();
  const userId = useAppSelector((state) => state.auth.user?.id);
  const [status, setStatus] = useState<VerificationRequestStatus>('PENDING');
  const { page, size, totalCount, totalPages, setPage, setSize, setTotalCount, setTotalPages } =
    usePagination();

  const { data, isFetching } = useFetchVerificationQueueQuery(
    { page, size, status },
    { refetchOnMountOrArgChange: true },
  );
  const { data: reasons } = useGetVerificationReasonsQuery();
  const claimMinutes = reasons?.data?.claimMinutes ?? 60;

  useEffect(() => {
    if (data?.data) {
      setTotalCount(data.data.totalCount);
      setTotalPages(data.data.totalPages);
    }
  }, [data, setTotalCount, setTotalPages]);

  const columns = useMemo<ColumnDef<VerificationQueueRow>[]>(
    () => [
      {
        header: t('pages.verification.col.contributor'),
        accessorKey: 'contributor',
        cell: ({ row }) => (
          <Link
            to={`/contributors/verification/${row.original.id}`}
            className="text-(--ink) underline-offset-2 hover:underline"
          >
            {row.original.contributor.displayName || row.original.contributor.name || '—'}
          </Link>
        ),
      },
      {
        header: t('pages.verification.col.requestedBy'),
        accessorKey: 'requestedBy',
        cell: ({ row }) => row.original.requestedBy?.name ?? '—',
      },
      {
        header: t('pages.verification.col.asked'),
        accessorKey: 'createdAt',
        cell: ({ row }) => formatDate(row.original.createdAt, 'DD MMM YYYY'),
      },
      {
        header: t('pages.verification.col.evidence'),
        accessorKey: 'links',
        cell: ({ row }) =>
          t('pages.verification.evidence.count', {
            links: row.original.links.length,
            files: row.original.files.length,
            note: t(row.original.note ? 'pages.verification.evidence.withNote' : 'pages.verification.evidence.noNote'),
          }),
      },
      {
        header: t('pages.verification.col.state'),
        accessorKey: 'status',
        cell: ({ row }) => {
          const request = row.original;
          if (request.status !== 'PENDING') return <StatusBadge status={request.status} />;
          if (heldByMe(request, userId, claimMinutes)) return t('pages.verification.heldByYou');
          if (heldByOther(request, userId, claimMinutes)) {
            return t('pages.verification.heldBy', { name: request.claimedBy?.name ?? '' });
          }
          return <span className="text-(--muted)">{t('pages.verification.unclaimed')}</span>;
        },
      },
    ],
    [t, userId, claimMinutes],
  );

  return (
    <UserLayout>
      <PageHeader
        title={t('pages.contributors.verification')}
        description={t('pages.verification.queue.description')}
      />
      <div className="flex w-full flex-col gap-4">
        <div className="w-full sm:max-w-[240px]">
          <Select
            label={t('pages.verification.queue.show')}
            required
            value={status}
            options={STATUSES.map((value) => ({
              value,
              label: t(`pages.verification.queue.status.${value}`),
            }))}
            onChange={(value) => {
              setStatus(value as VerificationRequestStatus);
              setPage(0);
            }}
          />
        </div>
        <Table
          data={data?.data?.rows ?? []}
          columns={columns}
          isLoading={isFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          noDataMessage={t(
            status === 'PENDING'
              ? 'pages.contributors.verificationEmpty'
              : 'pages.verification.queue.empty',
          )}
        />
      </div>
    </UserLayout>
  );
};

export default ContributorVerificationQueuePage;
