import { FormEvent, ReactNode, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import { useI18n } from '@/i18n/i18n';
import { useConfirmMfaMutation, useStartMfaMutation } from '@/state/api/apiMutationSlice';
import RecoveryCodes from './RecoveryCodes';
import { twoStepError } from './twoStep.helper';

interface TwoStepSetupProps {
  /** Called once it is on and the recovery codes have been shown. */
  onDone: () => void;
  /** What sits opposite the main button until it is on. */
  back: ReactNode;
}

/** Password, then the app's first code, then the recovery codes. */
const TwoStepSetup = ({ onDone, back }: TwoStepSetupProps) => {
  const { t } = useI18n();
  const [start, startState] = useStartMfaMutation();
  const [confirm, confirmState] = useConfirmMfaMutation();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string>();

  const app = startState.data?.data;
  const recoveryCodes = confirmState.data?.data.recoveryCodes;

  const submit = async (event: FormEvent, work: () => Promise<unknown>) => {
    event.preventDefault();
    setProblem(undefined);
    try {
      await work();
    } catch (error) {
      setProblem(twoStepError(error, t));
    }
  };

  if (recoveryCodes) return <RecoveryCodes codes={recoveryCodes} onDone={onDone} />;

  if (!app) {
    return (
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => submit(event, () => start({ currentPassword: password }).unwrap())}
      >
        <Input
          type="password"
          name="currentPassword"
          autoComplete="current-password"
          required
          label={t('auth.change.current')}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          errorMessage={problem}
        />
        <ActionRow>
          {back}
          <Button primary submit isLoading={startState.isLoading} disabled={!password}>
            {t('common.continue')}
          </Button>
        </ActionRow>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => submit(event, () => confirm({ code }).unwrap())}
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        {/* A code reader needs dark on light and a quiet edge. */}
        <div className="rounded-md border border-(--line) bg-white p-3">
          <QRCodeSVG value={app.address} size={160} title={t('twoStep.setup.qr')} />
        </div>
        <div className="min-w-0 flex-1 basis-56">
          <p className="max-w-[65ch] type-body text-(--ink)">{t('twoStep.setup.scan')}</p>
          <p className="mt-3 type-meta">{t('twoStep.setup.key')}</p>
          <p className="mt-1 type-body tabular-nums text-(--ink) [overflow-wrap:anywhere]">
            {app.key.match(/.{1,4}/g)?.join(' ')}
          </p>
        </div>
      </div>
      <Input
        name="code"
        autoComplete="one-time-code"
        required
        label={t('twoStep.setup.code')}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        errorMessage={problem}
      />
      <ActionRow>
        {back}
        <Button primary submit isLoading={confirmState.isLoading} disabled={!code.trim()}>
          {t('twoStep.setup.turnOn')}
        </Button>
      </ActionRow>
    </form>
  );
};

export default TwoStepSetup;
