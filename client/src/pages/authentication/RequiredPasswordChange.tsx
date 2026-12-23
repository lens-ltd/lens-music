import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import Button from '@/components/inputs/Button';
import AuthLayout from '@/components/layout/AuthLayout';
import { useI18n } from '@/i18n/i18n';
import { clearSession } from '@/state/features/authSlice';
import { useAppDispatch } from '@/state/hooks';

/** The only screen open to someone still using the password they were given. */
const RequiredPasswordChange = ({ onChanged }: { onChanged: () => void }) => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();

  return (
    <AuthLayout>
      <h1 className="type-page-title">{t('auth.reset.title')}</h1>
      <p className="mt-2 mb-6 type-body text-(--muted)">{t('auth.change.required')}</p>
      <ChangePasswordForm
        onChanged={onChanged}
        back={<Button onClick={() => dispatch(clearSession())}>{t('nav.signOut')}</Button>}
      />
    </AuthLayout>
  );
};

export default RequiredPasswordChange;
