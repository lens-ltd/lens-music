import type { ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import { useI18n } from '@/i18n/i18n';
import { useChangePasswordMutation } from '@/state/api/apiMutationSlice';
import { setSession } from '@/state/features/authSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import { apiErrorMessage } from '@/utils/api-error';
import { newPasswordRule, passwordRefusal } from '@/utils/password.helper';

interface Values {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface ChangePasswordFormProps {
  onChanged: () => void;
  /** What sits opposite the save button. */
  back?: ReactNode;
  className?: string;
}

/** Current password, new password, and the new one again. */
const ChangePasswordForm = ({ onChanged, back, className }: ChangePasswordFormProps) => {
  const { t } = useI18n();
  const email = useAppSelector((state) => state.auth.user?.email);
  const dispatch = useAppDispatch();
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const { control, handleSubmit, getValues, reset, setError, formState: { errors } } = useForm<Values>({
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      // Every session ended, this one too: the answer opens the next.
      const { data } = await changePassword({ currentPassword, newPassword }).unwrap();
      dispatch(setSession(data));
      toast.success(t('auth.change.success'));
      reset();
      onChanged();
    } catch (error) {
      const refusal = passwordRefusal(error, t);
      if (refusal) {
        setError('newPassword', { message: refusal }, { shouldFocus: true });
        return;
      }
      toast.error(apiErrorMessage(error, t('auth.change.failure')));
    }
  });

  return (
    <form className={className ?? 'flex flex-col gap-4'} onSubmit={onSubmit} noValidate>
      <Controller
        control={control}
        name="currentPassword"
        rules={{ required: t('auth.passwordRequired') }}
        render={({ field }) => (
          <Input
            {...field}
            type="password"
            autoComplete="current-password"
            required
            label={t('auth.change.current')}
            errorMessage={errors.currentPassword?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="newPassword"
        rules={{
          required: t('auth.passwordRequired'),
          validate: newPasswordRule(t, email),
        }}
        render={({ field }) => (
          <Input
            {...field}
            type="password"
            autoComplete="new-password"
            required
            label={t('auth.reset.newPassword')}
            errorMessage={errors.newPassword?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="confirmPassword"
        rules={{
          required: t('auth.passwordConfirmRequired'),
          validate: (value) => value === getValues('newPassword') || t('auth.passwordMismatch'),
        }}
        render={({ field }) => (
          <Input
            {...field}
            type="password"
            autoComplete="new-password"
            required
            label={t('auth.reset.confirm')}
            errorMessage={errors.confirmPassword?.message}
          />
        )}
      />
      <ActionRow className="pt-2">
        {back}
        <Button primary submit isLoading={isLoading}>
          {t('auth.reset.save')}
        </Button>
      </ActionRow>
    </form>
  );
};

export default ChangePasswordForm;
