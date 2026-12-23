import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import Table from '@/components/table/Table';
import UserLayout from '@/containers/UserLayout';
import { useEarningsColumns } from '@/hooks/earnings/columns.earnings';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { useUpdateWorkspaceMutation } from '@/state/api/apiMutationSlice';
import { useFetchEarningsHistoryQuery, useGetEarningsQuery } from '@/state/api/apiQuerySlice';
import { PAYOUT_CURRENCIES } from '@/types/models/earnings.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatMinor } from '@/utils/money';
import PayoutsSection from './PayoutsSection';

/** What the open workspace earned, for its owners. */
const EarningsPage = () => {
  const { t, language } = useI18n();
  const { active, isOwner } = useWorkspace();
  const id = active?.id ?? '';
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const options = { skip: !id || !isOwner, refetchOnMountOrArgChange: true };
  const { data, error, refetch } = useGetEarningsQuery(id, options);
  const history = useFetchEarningsHistoryQuery({ id, page, size }, options);
  const { earningsColumns } = useEarningsColumns();
  const [updateWorkspace] = useUpdateWorkspaceMutation();
  const earnings = data?.data;

  if (active && !isOwner) return <Navigate to="/workspace" replace />;

  const chooseCurrency = async (payoutCurrency: string) => {
    try {
      await updateWorkspace({ id, body: { payoutCurrency } }).unwrap();
      toast.success(t('earnings.currency.saved'));
      await refetch();
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('earnings.currency.error')));
    }
  };
  const names = new Intl.DisplayNames(language, { type: 'currency' });

  return (
    <UserLayout>
      <PageHeader title={t('nav.earnings')} description={t('earnings.description')} />
      <div className="flex w-full flex-col gap-8">
        <SectionCard title={t('earnings.balance')} description={t('earnings.balance.hint')}>
          {error ? (
            <p className="type-body text-(--muted)">{apiErrorMessage(error, t('earnings.loadError'))}</p>
          ) : !earnings ? (
            <p className="type-body text-(--muted)">{t('common.loading')}</p>
          ) : (
            <div className="grid items-end gap-6 sm:grid-cols-2">
              <ul className="flex flex-wrap gap-x-8 gap-y-2">
                {earnings.balances.map(({ currency, amountMinor }) => (
                  <li key={currency} className="type-page-title tabular-nums text-(--ink)">
                    {formatMinor(amountMinor, currency, language)}
                  </li>
                ))}
                {!earnings.balances.length && (
                  <li className="type-body text-(--muted)">{t('earnings.balance.none')}</li>
                )}
              </ul>
              <Select
                label={t('earnings.currency')}
                value={earnings.payoutCurrency ?? undefined}
                required
                placeholder={t('earnings.currency.choose')}
                options={PAYOUT_CURRENCIES.map((code) => ({
                  value: code,
                  label: `${names.of(code)} (${code})`,
                }))}
                onChange={(value) => void chooseCurrency(value)}
              />
            </div>
          )}
        </SectionCard>
        {earnings && (
          <PayoutsSection
            workspaceId={id}
            earnings={earnings}
            onChange={() => {
              void refetch();
              void history.refetch();
            }}
          />
        )}
        <SectionCard variant="open" title={t('earnings.history')}>
          <Table
            columns={earningsColumns}
            data={history.data?.data.rows ?? []}
            page={page}
            size={size}
            totalCount={history.data?.data.totalCount ?? 0}
            totalPages={history.data?.data.totalPages ?? 1}
            setPage={(next) => {
              setPage(next);
              return { type: 'earnings/page' };
            }}
            setSize={(next) => {
              setSize(next);
              setPage(0);
              return { type: 'earnings/size' };
            }}
            isLoading={history.isFetching}
            noDataMessage={t('earnings.history.none')}
          />
        </SectionCard>
      </div>
    </UserLayout>
  );
};

export default EarningsPage;
