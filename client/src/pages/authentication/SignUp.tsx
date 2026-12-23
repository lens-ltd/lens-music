import { useState } from 'react';
import AuthLayout from '@/components/layout/AuthLayout';
import { Controller, useForm } from 'react-hook-form';
import { ErrorResponse, Link, Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import Input from '@/components/inputs/Input';
import Button from '@/components/inputs/Button';
import { useRegisterMutation } from '@/state/api/apiMutationSlice';
import { useAppSelector } from '@/state/hooks';
import { validateInputs } from '@/utils/validations.helper';

import { LuEye, LuEyeOff } from 'react-icons/lu';
import PhoneField from "@/components/inputs/PhoneField";
import { phoneRules } from "@/utils/phone.helper";
import { newPasswordRule, passwordRefusal } from '@/utils/password.helper';
import { useI18n } from '@/i18n/i18n';

const SignUp = () => {
  const { token: authToken, user: authUser } = useAppSelector((state) => state.auth);
  const { t } = useI18n();
  /** The address the email went to, once the form is sent. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    handleSubmit,
    control,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    },
  });

  const [register, registerState] = useRegisterMutation();

  if (authToken && authUser?.id) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (formData: {
    name: string;
    email: string;
    phoneNumber?: string;
    password: string;
  }) => {
    try {
      const email = formData.email.trim().toLowerCase();
      await register({
        name: formData.name.trim(),
        email,
        phoneNumber: formData.phoneNumber?.trim() || undefined,
        password: formData.password,
      }).unwrap();
      setSentTo(email);
    } catch (error) {
      const refusal = passwordRefusal(error, t);
      if (refusal) {
        setError('password', { message: refusal }, { shouldFocus: true });
        return;
      }
      toast.error(
        (error as ErrorResponse)?.data?.message ||
          t('auth.signup.failure'),
      );
    }
  };

  if (sentTo) {
    return (
      <AuthLayout>
        <div role="status">
          <h1 className="type-page-title">{t('auth.signup.sent.title')}</h1>
          <p className="mt-2 type-body text-(--muted) [overflow-wrap:anywhere]">
            {t('auth.signup.sent.description', { email: sentTo })}
          </p>
        </div>
        <p className="mt-4 type-body text-(--muted)">{t('auth.signup.sent.help')}</p>
        <div className="mt-6 flex flex-col gap-3">
          <Button primary size="lg" className="w-full" route="/auth/login">
            {t('nav.signIn')}
          </Button>
          {/* The form keeps what was typed, so asking again takes one press. */}
          <Button size="lg" className="w-full" onClick={() => setSentTo(null)}>
            {t('auth.signup.sent.again')}
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
          <h1 className="type-page-title">
            {t('auth.signup.title')}
          </h1>
          <p className="mt-2 type-body text-(--muted)">
            {t('auth.signup.description')}
          </p>

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)}>
            <Controller
              control={control}
              name="name"
              rules={{ required: t('auth.nameRequired') }}
              render={({ field }) => (
                <Input label={t('auth.fullName')} required placeholder={t('auth.namePlaceholder')} {...field} errorMessage={errors.name?.message} />
              )}
            />

            <Controller
              control={control}
              name="email"
              rules={{
                required: t('auth.emailRequired'),
                validate: (value) => validateInputs(value, 'email') || t('auth.emailInvalid'),
              }}
              render={({ field }) => (
                <Input label={t('auth.email')} required placeholder={t('auth.emailPlaceholder')} type="email" {...field} errorMessage={errors.email?.message} />
              )}
            />

            <Controller
              control={control}
              name="phoneNumber"
              rules={phoneRules}
              render={({ field }) => (
                <PhoneField label={t('auth.phone')} placeholder={t('auth.optional')} {...field} errorMessage={errors.phoneNumber?.message} />
              )}
            />

            <Controller
              control={control}
              name="password"
              rules={{
                required: t('auth.passwordRequired'),
                validate: newPasswordRule(t, watch('email')),
              }}
              render={({ field }) => (
                <Input
                  label={t('auth.password')}
                  required
                  placeholder={t('auth.passwordCreate')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  suffixIcon={showPassword ? LuEyeOff : LuEye}
                  suffixIconHandler={(event) => {
                    event.preventDefault();
                    setShowPassword(!showPassword);
                  }}
                  {...field}
                  errorMessage={errors.password?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="confirmPassword"
              rules={{
                required: t('auth.passwordConfirmRequired'),
                validate: (value) => value === watch('password') || t('auth.passwordMismatch'),
              }}
              render={({ field }) => (
                <Input
                  label={t('auth.passwordConfirm')}
                  required
                  placeholder={t('auth.passwordConfirmPlaceholder')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  suffixIcon={showPassword ? LuEyeOff : LuEye}
                  suffixIconHandler={(event) => {
                    event.preventDefault();
                    setShowPassword(!showPassword);
                  }}
                  {...field}
                  errorMessage={errors.confirmPassword?.message}
                />
              )}
            />

            <Button primary submit disabled={registerState.isLoading} isLoading={registerState.isLoading} size="lg" className="w-full">
              {t('nav.createAccount')}
            </Button>
          </form>

          <p className="mt-6 text-center type-body text-(--muted)">
            {t('auth.signup.already')}{' '}
            <Link to="/auth/login" className="link-sweep text-(--signal)">
              {t('nav.signIn')}
            </Link>
          </p>
    </AuthLayout>
  );
};

export default SignUp;
