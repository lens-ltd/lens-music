import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import Button from '@/components/inputs/Button';
import AuthLayout from '@/components/layout/AuthLayout';
import { useSignOut } from '@/hooks/auth/useSignOut';
import { useI18n } from '@/i18n/i18n';

/** The only screen open to someone still using the password they were given. */
const RequiredPasswordChange = ({ onChanged }: { onChanged: () => void }) => {
  const { t } = useI18n();
  const signOut = useSignOut();

  return (
    <AuthLayout>
      <h1 className="type-page-title">{t('auth.reset.title')}</h1>
      <p className="mt-2 mb-6 type-body text-(--muted)">{t('auth.change.required')}</p>
      <ChangePasswordForm
        onChanged={onChanged}
        back={<Button onClick={() => void signOut()}>{t('nav.signOut')}</Button>}
      />
    </AuthLayout>
  );
};

export default RequiredPasswordChange;
