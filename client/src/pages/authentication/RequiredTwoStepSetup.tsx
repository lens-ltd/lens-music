import TwoStepSetup from '@/components/auth/TwoStepSetup';
import Button from '@/components/inputs/Button';
import AuthLayout from '@/components/layout/AuthLayout';
import { useSignOut } from '@/hooks/auth/useSignOut';
import { useI18n } from '@/i18n/i18n';

/** The only screen open to someone whose time to set up two-step sign-in is over. */
const RequiredTwoStepSetup = ({ onDone }: { onDone: () => void }) => {
  const { t } = useI18n();
  const signOut = useSignOut();

  return (
    <AuthLayout>
      <h1 className="type-page-title">{t('twoStep.required.title')}</h1>
      <p className="mt-2 mb-6 type-body text-(--muted)">{t('twoStep.required.help')}</p>
      <TwoStepSetup onDone={onDone} back={<Button onClick={() => void signOut()}>{t('nav.signOut')}</Button>} />
    </AuthLayout>
  );
};

export default RequiredTwoStepSetup;
