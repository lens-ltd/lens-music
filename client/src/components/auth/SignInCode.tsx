import { FormEvent, useState } from 'react';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import { useI18n } from '@/i18n/i18n';
import { useLoginWithCodeMutation } from '@/state/api/apiMutationSlice';
import type { User } from '@/types/models/user.types';
import { errorCodeOf, twoStepError } from './twoStep.helper';

interface SignInCodeProps {
  /** What the password step answered with. */
  challenge: string;
  onSignedIn: (session: { accessToken: string; user: User }) => void;
  /** Back to the password, with the reason when the time ran out. */
  onRestart: (reason?: string) => void;
}

/** The second step of signing in. */
const SignInCode = ({ challenge, onSignedIn, onRestart }: SignInCodeProps) => {
  const { t } = useI18n();
  const [login, { isLoading }] = useLoginWithCodeMutation();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(undefined);
    try {
      onSignedIn((await login({ challenge, code }).unwrap()).data);
    } catch (error) {
      const reason = twoStepError(error, t);
      if (errorCodeOf(error) === 'mfa.challengeExpired') onRestart(reason);
      else setProblem(reason);
    }
  };

  return (
    <>
      <h1 className="type-page-title">{t('twoStep.signIn.title')}</h1>
      <p className="mt-2 type-body text-(--muted)">{t('twoStep.signIn.description')}</p>
      <form className="mt-6 flex flex-col gap-4" noValidate onSubmit={(event) => void submit(event)}>
        <Input
          name="code"
          autoComplete="one-time-code"
          required
          label={t('twoStep.signIn.code')}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          errorMessage={problem}
        />
        <p className="field-help">{t('twoStep.signIn.lost')}</p>
        <ActionRow>
          <Button size="lg" onClick={() => onRestart()}>
            {t('common.back')}
          </Button>
          <Button primary submit size="lg" isLoading={isLoading} disabled={!code.trim()}>
            {t('nav.signIn')}
          </Button>
        </ActionRow>
      </form>
    </>
  );
};

export default SignInCode;
