import { useMemo, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import Table from '@/components/table/Table';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { useFetchPayoutsQuery } from '@/state/api/apiQuerySlice';
import { PAYOUT_STATUSES, PayoutDecision, StaffPayout } from '@/types/models/payout.types';
import { formatMinor } from '@/utils/money';
import { formatDate } from '@/utils/strings.helper';
import DecidePayoutModal, { PayoutQuestion } from './DecidePayoutModal';

const ALL = 'ALL';
const NEXT: Partial<Record<string, Array<PayoutDecision['action']>>> = {
  REQUESTED: ['decline', 'approve'],
  APPROVED: ['fail', 'paid'],
};

/** Requests to be paid, for finance. */
const PayoutsPage = () => {
  const { t, language } = useI18n();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [status, setStatus] = useState(ALL);
  const [question, setQuestion] = useState<PayoutQuestion | null>(null);
  const payouts = useFetchPayoutsQuery(
    { page, size, ...(status === ALL ? {} : { status }) },
    { refetchOnMountOrArgChange: true },
  );

  const columns = useMemo<ColumnDef<StaffPayout>[]>(
    () => [
      {
        header: t('payouts.to'),
        accessorKey: 'workspace',
        cell: ({ row: { original: payout } }) => (
          <span className="block min-w-32 max-w-64">
            <span className="block truncate text-(--ink)">{payout.workspace.name}</span>
            <span className="block type-meta">
              {t('payouts.asked', { date: formatDate(payout.createdAt, 'D MMM YYYY') })}
            </span>
            {(payout.reference || payout.reason) && (
              <span className="block truncate type-meta">{payout.reference ?? payout.reason}</span>
            )}
          </span>
        ),
      },
      {
        header: t('earnings.amount'),
        accessorKey: 'amountMinor',
        cell: ({ row: { original: payout } }) => (
          <span className="whitespace-nowrap tabular-nums text-(--ink)">
            {formatMinor(payout.amountMinor, payout.currency, language)}
          </span>
        ),
      },
      {
        header: t('payouts.pays'),
        accessorKey: 'paidMinor',
        cell: ({ row: { original: payout } }) => (
          <span className="whitespace-nowrap tabular-nums">
            {payout.paidMinor ? formatMinor(payout.paidMinor, payout.paidCurrency, language) : payout.paidCurrency}
          </span>
        ),
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: t('payouts.decision'),
        id: 'actions',
        cell: ({ row: { original: payout } }) => {
          const actions = NEXT[payout.status];
          if (!actions) return '—';
          if (payout.isYours) return <span className="type-meta">{t('payouts.yours')}</span>;
          return (
            <span className="flex gap-2">
              {actions.map((action) => (
                <Button key={action} size="sm" onClick={() => setQuestion({ payout, action })}>
                  {t(`payouts.${action}`)}
                </Button>
              ))}
            </span>
          );
        },
      },
    ],
    [t, language],
  );

  return (
    <UserLayout>
      <PageHeader title={t('nav.payouts')} description={t('payouts.description')} />
      <div className="flex w-full flex-col gap-4">
        {payouts.data && !payouts.data.data.isOpen && (
          <p className="rounded-md bg-(--surface) px-4 py-3 type-body text-(--ink)">{t('payouts.closed')}</p>
        )}
        <div className="w-full sm:w-56">
          <Select
            label={t('table.status')}
            required
            value={status}
            options={[
              { value: ALL, label: t('payouts.all') },
              ...PAYOUT_STATUSES.map((value) => ({ value, label: t(`status.${value.toLowerCase()}`) })),
            ]}
            onChange={(value) => {
              setStatus(value);
              setPage(0);
            }}
          />
        </div>
        <Table
          columns={columns}
          data={payouts.data?.data.rows ?? []}
          page={page}
          size={size}
          totalCount={payouts.data?.data.totalCount ?? 0}
          totalPages={payouts.data?.data.totalPages ?? 1}
          setPage={(next) => {
            setPage(next);
            return { type: 'payouts/page' };
          }}
          setSize={(next) => {
            setSize(next);
            setPage(0);
            return { type: 'payouts/size' };
          }}
          isLoading={payouts.isFetching}
          noDataMessage={t('payouts.empty')}
        />
      </div>
      <DecidePayoutModal
        question={question}
        onClose={(isDone) => {
          setQuestion(null);
          if (isDone) void payouts.refetch();
        }}
      />
    </UserLayout>
  );
};

export default PayoutsPage;
