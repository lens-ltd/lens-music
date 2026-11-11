import { Controller, useForm } from 'react-hook-form';
import AuthLayout from '@/components/layout/AuthLayout';
import { useEffect } from 'react';
import { ErrorResponse, Link } from 'react-router-dom';
import { toast } from 'sonner';
import Input from '@/components/inputs/Input';
import Button from '@/components/inputs/Button';
import { validateInputs } from '@/utils/validations.helper';
import { useRequestPasswordResetMutation } from '@/state/api/apiMutationSlice';
import { useI18n } from '@/i18n/i18n';

const ForgotPassword = () => {
  const { t } = useI18n();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ defaultValues: { email: '' } });

  const [requestReset, requestState] = useRequestPasswordResetMutation();

  useEffect(() => {
    if (requestState.isSuccess) {
      toast.success(requestState.data?.message || t('auth.forgot.success'));
      reset();
    }

    if (requestState.isError) {
      toast.error(
        (requestState.error as ErrorResponse)?.data?.message ||
          t('auth.forgot.failure'),
      );
    }
  }, [requestState.data?.message, requestState.error, requestState.isError, requestState.isSuccess, reset, t]);

  return (
    <AuthLayout widthClassName="max-w-[440px]">
          <h1 className="type-page-title text-2xl" >
            {t('auth.forgot.title')}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-(--muted)">
            {t('auth.forgot.description')}
          </p>

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit((data) => requestReset(data))}>
            <Controller
              control={control}
              name="email"
              rules={{
                required: t('auth.emailRequired'),
                validate: (value) => validateInputs(value, 'email') || t('auth.emailInvalid'),
              }}
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Input label={t('auth.email')} required placeholder={t('auth.emailPlaceholder')} {...field} />
                  {errors.email && <p className="text-(--danger) text-[13px] font-normal">{String(errors.email.message)}</p>}
                </div>
              )}
            />

            <Button primary submit isLoading={requestState.isLoading} className="w-full py-3 text-[13px] font-normal">
              {t('auth.forgot.send')}
            </Button>
          </form>

          <p className="mt-5 text-center text-[13px] text-(--muted) font-normal">
            {t('auth.forgot.remembered')}{' '}
            <Link to="/auth/login" className="link-sweep type-body-sm text-(--signal)">
              {t('auth.forgot.return')}
            </Link>
          </p>
    </AuthLayout>
  );
};

export default ForgotPassword;
