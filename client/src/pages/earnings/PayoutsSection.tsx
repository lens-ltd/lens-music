import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import { errorCodeOf, twoStepError } from '@/components/auth/twoStep.helper';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import Select from '@/components/inputs/Select';
import { ActionRow } from '@/components/layout/PageFooter';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useCancelPayoutMutation, useRequestPayoutMutation } from '@/state/api/apiMutationSlice';
import { useFetchWorkspacePayoutsQuery } from '@/state/api/apiQuerySlice';
import { Earnings } from '@/types/models/earnings.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatMinor, parseAmount, toAmountText } from '@/utils/money';
import { formatDate } from '@/utils/strings.helper';

/** Asking for the balance, and what became of earlier requests. Hidden until payouts are open. */
const PayoutsSection = ({
  workspaceId,
  earnings,
  onChange,
}: {
  workspaceId: string;
  earnings: Earnings;
  onChange: () => void;
}) => {
  const { t, language } = useI18n();
  const { data, refetch } = useFetchWorkspacePayoutsQuery(workspaceId, { refetchOnMountOrArgChange: true });
  const [requestPayout, requesting] = useRequestPayoutMutation();
  const [cancelPayout, cancelling] = useCancelPayoutMutation();
  const [isAsking, setIsAsking] = useState(false);
  const [currency, setCurrency] = useState('');
  const [amount, setAmount] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();

  const payouts = data?.data.payouts ?? [];
  if (!data || (!data.data.isOpen && !payouts.length)) return null;
  const available = earnings.balances.filter(({ amountMinor }) => BigInt(amountMinor) > 0n);
  const isWaiting = payouts.some(({ status }) => status === 'REQUESTED');
  const canAsk = data.data.isOpen && !isWaiting && available.length > 0;

  const choose = (code: string) => {
    const balance = available.find((item) => item.currency === code);
    setCurrency(code);
    setAmount(balance ? toAmountText(balance.amountMinor, code) : '');
    setError(undefined);
  };
  const reload = () => {
    void refetch();
    onChange();
  };

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    const amountMinor = parseAmount(amount, currency);
    if (!amountMinor) {
      setError(t('payouts.ask.badAmount'));
      return;
    }
    try {
      await requestPayout({ workspaceId, body: { currency, amountMinor, code: code.trim() } }).unwrap();
      toast.success(t('payouts.ask.sent'));
      setIsAsking(false);
      reload();
    } catch (failure) {
      setError(
        errorCodeOf(failure)?.startsWith('mfa.')
          ? twoStepError(failure, t)
          : apiErrorMessage(failure, t('payouts.ask.error')),
      );
    }
  };

  const cancel = async (payoutId: string) => {
    try {
      await cancelPayout({ workspaceId, payoutId }).unwrap();
      toast.success(t('payouts.cancelled'));
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('payouts.cancel.error')));
    } finally {
      reload();
    }
  };

  return (
    <SectionCard
      title={t('nav.payouts')}
      description={t(earnings.payoutCurrency ? 'payouts.hint' : 'payouts.chooseCurrency')}
      action={
        canAsk && earnings.payoutCurrency ? (
          <Button
            primary
            onClick={() => {
              choose(available[0].currency);
              setCode('');
              setIsAsking(true);
            }}
          >
            {t('payouts.ask')}
          </Button>
        ) : undefined
      }
    >
      {payouts.length ? (
        <ul className="flex flex-col">
          {payouts.map((payout) => (
            <li
              key={payout.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-(--line-soft) py-3 first:pt-0 last:border-b-0 last:pb-0"
            >
              <div className="min-w-0 flex-1 basis-48">
                <p className="type-body tabular-nums text-(--ink)">
                  {formatMinor(payout.amountMinor, payout.currency, language)}
                  {payout.paidMinor && payout.paidCurrency !== payout.currency
                    ? ` (${formatMinor(payout.paidMinor, payout.paidCurrency, language)})`
                    : ''}
                </p>
                <p className="type-meta [overflow-wrap:anywhere]">
                  {t('payouts.asked', { date: formatDate(payout.createdAt, 'D MMM YYYY') })}
                  {payout.reference ? ` ${t('payouts.reference', { reference: payout.reference })}` : ''}
                  {payout.reason ? ` ${payout.reason}` : ''}
                </p>
              </div>
              <StatusBadge status={payout.status} />
              {payout.status === 'REQUESTED' && (
                <Button isLoading={cancelling.isLoading} onClick={() => void cancel(payout.id)}>
                  {t('payouts.cancel')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-body text-(--muted)">{t('payouts.none')}</p>
      )}

      <Modal isOpen={isAsking} onClose={() => setIsAsking(false)} heading={t('payouts.ask')}>
        <form className="flex w-full flex-col gap-4" onSubmit={ask} noValidate>
          {available.length > 1 && (
            <Select
              label={t('payouts.ask.from')}
              required
              value={currency}
              options={available.map((item) => ({
                value: item.currency,
                label: formatMinor(item.amountMinor, item.currency, language),
              }))}
              onChange={choose}
            />
          )}
          <Input
            label={t('payouts.ask.amount', { currency })}
            required
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(undefined);
            }}
          />
          {earnings.payoutCurrency !== currency && (
            <p className="type-meta">{t('payouts.ask.rate', { currency: earnings.payoutCurrency ?? '' })}</p>
          )}
          <div className="flex flex-col gap-1.5">
            <Input
              label={t('payouts.code')}
              required
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError(undefined);
              }}
            />
            <p className="field-help">
              {t('payouts.code.hint')}{' '}
              <Link to="/settings/security" className="underline underline-offset-4">
                {t('payouts.code.setUp')}
              </Link>
            </p>
          </div>
          {error && (
            <p role="alert" className="type-caption text-(--danger)">
              {error}
            </p>
          )}
          <ActionRow>
            <Button onClick={() => setIsAsking(false)}>{t('common.cancel')}</Button>
            <Button primary submit isLoading={requesting.isLoading} disabled={!code.trim()}>
              {t('payouts.ask')}
            </Button>
          </ActionRow>
        </form>
      </Modal>
    </SectionCard>
  );
};

export default PayoutsSection;
