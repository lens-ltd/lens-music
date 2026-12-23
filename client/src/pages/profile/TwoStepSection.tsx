import { FormEvent, useState } from 'react';
import { toast } from 'sonner';
import RecoveryCodes from '@/components/auth/RecoveryCodes';
import { twoStepError } from '@/components/auth/twoStep.helper';
import TwoStepSetup from '@/components/auth/TwoStepSetup';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import SectionCard from '@/components/layout/SectionCard';
import { useEmailConfirmation } from '@/hooks/auth/useEmailConfirmation';
import { useI18n } from '@/i18n/i18n';
import { useRenewRecoveryCodesMutation, useStopMfaMutation } from '@/state/api/apiMutationSlice';
import { useFetchMfaQuery } from '@/state/api/apiQuerySlice';
import { formatDate } from '@/utils/strings.helper';

/** Turning two-step sign-in on and off, and new recovery codes. */
const TwoStepSection = () => {
  const { t } = useI18n();
  const { data, isError, refetch } = useFetchMfaQuery(undefined, { refetchOnMountOrArgChange: true });
  const { refresh: refreshAccess } = useEmailConfirmation();
  const [stop, { isLoading: isStopping }] = useStopMfaMutation();
  const [renew, { isLoading: isRenewing }] = useRenewRecoveryCodesMutation();
  const [open, setOpen] = useState<'setup' | 'stop' | 'renew'>();
  const [codes, setCodes] = useState<string[]>();
  const [form, setForm] = useState({ currentPassword: '', code: '' });
  const [problem, setProblem] = useState<string>();

  const mfa = data?.data;

  const close = () => {
    setOpen(undefined);
    setCodes(undefined);
    setForm({ currentPassword: '', code: '' });
    setProblem(undefined);
    void refetch();
    void refreshAccess();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(undefined);
    try {
      if (open === 'stop') {
        await stop(form).unwrap();
        toast.success(t('twoStep.stop.done'));
        close();
      } else {
        setCodes((await renew({ code: form.code }).unwrap()).data.recoveryCodes);
      }
    } catch (error) {
      setProblem(twoStepError(error, t));
    }
  };

  const description = () => {
    if (isError) return t('twoStep.loadFailed');
    if (!mfa) return t('common.loading');
    if (mfa.isOn) return t('twoStep.on', { count: mfa.recoveryCodesLeft });
    return mfa.dueAt ? t('twoStep.due', { date: formatDate(mfa.dueAt, 'D MMM YYYY') }) : t('twoStep.off');
  };

  const cancel = <Button onClick={close}>{t('common.cancel')}</Button>;

  return (
    <SectionCard
      variant="open"
      title={t('twoStep.title')}
      description={description()}
      bodyClassName={open ? undefined : 'hidden'}
      action={
        !open &&
        mfa &&
        (mfa.isOn ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setOpen('renew')}>{t('twoStep.renew.action')}</Button>
            {!mfa.isRequired && <Button onClick={() => setOpen('stop')}>{t('twoStep.stop.action')}</Button>}
          </div>
        ) : (
          <Button onClick={() => setOpen('setup')}>{t('twoStep.setup.start')}</Button>
        ))
      }
    >
      {open === 'setup' && <TwoStepSetup onDone={close} back={cancel} />}
      {codes && <RecoveryCodes codes={codes} onDone={close} />}
      {(open === 'stop' || open === 'renew') && !codes && (
        <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={submit}>
          <p className="max-w-[65ch] type-body text-(--muted) sm:col-span-2">{t(`twoStep.${open}.help`)}</p>
          {open === 'stop' && (
            <Input
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              required
              label={t('auth.change.current')}
              value={form.currentPassword}
              onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
            />
          )}
          <div className={open === 'renew' ? 'sm:col-span-2' : undefined}>
            <Input
              name="code"
              autoComplete="one-time-code"
              required
              label={t('twoStep.signIn.code')}
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
            />
          </div>
          {problem && (
            <p role="alert" className="type-meta text-(--danger) sm:col-span-2">
              {problem}
            </p>
          )}
          <ActionRow className="sm:col-span-2">
            {cancel}
            <Button
              primary={open === 'renew'}
              danger={open === 'stop'}
              submit
              isLoading={isStopping || isRenewing}
              disabled={!form.code.trim() || (open === 'stop' && !form.currentPassword)}
            >
              {t(`twoStep.${open}.action`)}
            </Button>
          </ActionRow>
        </form>
      )}
    </SectionCard>
  );
};

export default TwoStepSection;
