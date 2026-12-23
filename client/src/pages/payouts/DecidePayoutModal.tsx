import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { errorCodeOf, twoStepError } from '@/components/auth/twoStep.helper';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { KeyValueList, KeyValuePair } from '@/components/inputs/KeyValuePair';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useDecidePayoutMutation } from '@/state/api/apiMutationSlice';
import { PayoutDecision, StaffPayout } from '@/types/models/payout.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatMinor } from '@/utils/money';

export interface PayoutQuestion {
  payout: StaffPayout;
  action: PayoutDecision['action'];
}

/** Asks for what a decision needs: a code and a rate, a reference, or a reason. */
const DecidePayoutModal = ({
  question,
  onClose,
}: {
  question: PayoutQuestion | null;
  onClose: (isDone: boolean) => void;
}) => {
  const { t, language } = useI18n();
  const [decide, { isLoading }] = useDecidePayoutMutation();
  const [text, setText] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState<string>();
  useEffect(() => {
    setText('');
    setRate('');
    setError(undefined);
  }, [question]);
  // Kept while the window closes, so its words do not change on the way out.
  const [shown, setShown] = useState(question);
  if (question && question !== shown) setShown(question);
  if (!shown) return null;
  const { payout, action } = shown;
  const needsRate = action === 'approve' && payout.currency !== payout.paidCurrency;
  const isRefusal = action === 'decline' || action === 'fail';

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    const decision: PayoutDecision =
      action === 'approve'
        ? { action, body: { code: value, ...(needsRate ? { rate: rate.trim().replace(',', '.') } : {}) } }
        : action === 'paid'
          ? { action, body: { reference: value } }
          : { action, body: { reason: value } };
    try {
      await decide({ id: payout.id, ...decision }).unwrap();
      toast.success(t(`payouts.${action}.done`));
      onClose(true);
    } catch (failure) {
      setError(
        errorCodeOf(failure)?.startsWith('mfa.')
          ? twoStepError(failure, t)
          : apiErrorMessage(failure, t('payouts.decide.error')),
      );
    }
  };

  return (
    <Modal isOpen={question !== null} onClose={() => onClose(false)} heading={t(`payouts.${action}.heading`)}>
      <form className="flex w-full flex-col gap-4" onSubmit={send} noValidate>
        <p className="type-body text-(--ink)">{t(`payouts.${action}.body`)}</p>
        <KeyValueList>
          <KeyValuePair keyText="workspace" label={t('payouts.to')} valueText={payout.workspace.name} />
          <KeyValuePair
            keyText="amount"
            label={t('earnings.amount')}
            valueText={formatMinor(
              payout.paidMinor ?? payout.amountMinor,
              payout.paidMinor ? payout.paidCurrency : payout.currency,
              language,
            )}
          />
        </KeyValueList>
        {needsRate && (
          <Input
            label={t('payouts.rate', { from: payout.currency, to: payout.paidCurrency })}
            required
            value={rate}
            onChange={(event) => {
              setRate(event.target.value);
              setError(undefined);
            }}
          />
        )}
        <Input
          label={t(
            action === 'approve' ? 'payouts.code' : action === 'paid' ? 'payouts.referenceLabel' : 'payouts.reason',
          )}
          required
          autoComplete={action === 'approve' ? 'one-time-code' : 'off'}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(undefined);
          }}
        />
        {isRefusal && <p className="type-meta">{t('payouts.reason.hint')}</p>}
        {error && (
          <p role="alert" className="type-caption text-(--danger)">
            {error}
          </p>
        )}
        <ActionRow>
          <Button onClick={() => onClose(false)}>{t('common.cancel')}</Button>
          <Button
            submit
            primary={!isRefusal}
            danger={isRefusal}
            isLoading={isLoading}
            disabled={!text.trim() || (needsRate && !rate.trim())}
          >
            {t(`payouts.${action}`)}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default DecidePayoutModal;
