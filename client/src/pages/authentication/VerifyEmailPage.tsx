import { useEffect, useRef, useState } from 'react';
import AuthLayout from '@/components/layout/AuthLayout';
import Button from '@/components/inputs/Button';
import Loader from '@/components/inputs/Loader';
import { useLinkToken } from '@/hooks/auth/useLinkToken';
import { useEmailConfirmation } from '@/hooks/auth/useEmailConfirmation';
import { useI18n } from '@/i18n/i18n';
import { useVerifyEmailMutation } from '@/state/api/apiMutationSlice';
import { emailLinkFailure } from '@/utils/emailConfirmation.helper';

type Outcome = 'confirming' | 'confirmed' | 'already' | 'invalid' | 'expired';

/** Where the link in the confirmation email lands. Works signed in or out. */
const VerifyEmailPage = () => {
  const token = useLinkToken('/auth/verify-email');
  const { t } = useI18n();
  const { signedIn, resend, isSending, refresh } = useEmailConfirmation();
  const [verifyEmail] = useVerifyEmailMutation();
  const [outcome, setOutcome] = useState<Outcome>('confirming');
  // The link works once, so a second call (strict mode) would report it used.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const confirm = async () => {
      if (!token) {
        setOutcome('invalid');
        return;
      }
      try {
        await verifyEmail({ token }).unwrap();
        await refresh();
        setOutcome('confirmed');
      } catch (error) {
        const failure = emailLinkFailure(error);
        // A used link usually means the address is confirmed already.
        const me = await refresh();
        setOutcome(me?.emailVerified ? 'already' : failure);
      }
    };
    void confirm();
  }, [token, verifyEmail, refresh]);

  if (outcome === 'confirming') {
    return (
      <AuthLayout>
        <h1 className="type-page-title">{t('pages.verifyEmail.confirming')}</h1>
        <div className="mt-8 flex justify-center" role="status">
          <Loader />
        </div>
      </AuthLayout>
    );
  }

  const done = outcome === 'confirmed' || outcome === 'already';
  const title = {
    confirmed: t('pages.verifyEmail.confirmed.title'),
    already: t('pages.verifyEmail.already.title'),
    invalid: t('pages.verifyEmail.invalid.title'),
    expired: t('pages.verifyEmail.expired.title'),
  }[outcome];
  const description = {
    confirmed: t('pages.verifyEmail.confirmed.description'),
    already: t('pages.verifyEmail.confirmed.description'),
    invalid: t('pages.verifyEmail.invalid.description'),
    expired: t('pages.verifyEmail.expired.description'),
  }[outcome];

  return (
    <AuthLayout>
      <h1 className="type-page-title">{title}</h1>
      <p className="mt-2 type-body text-(--muted)">{description}</p>
      {!done && !signedIn && (
        <p className="mt-2 type-body text-(--muted)">{t('pages.verifyEmail.signedOutHint')}</p>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {!done && signedIn && (
          <Button
            primary
            size="lg"
            className="w-full"
            isLoading={isSending}
            onClick={() => void resend()}
          >
            {t('pages.verifyEmail.sendNew')}
          </Button>
        )}
        {signedIn ? (
          <Button primary={done} size="lg" className="w-full" route="/dashboard">
            {t('pages.verifyEmail.toDashboard')}
          </Button>
        ) : (
          <Button primary size="lg" className="w-full" route="/auth/login">
            {t('pages.verifyEmail.toSignIn')}
          </Button>
        )}
      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
