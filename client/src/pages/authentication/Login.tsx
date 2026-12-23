import { Controller, FieldValues, useForm } from 'react-hook-form';
import SignInCode from '@/components/auth/SignInCode';
import AuthLayout from '@/components/layout/AuthLayout';
import { validateInputs } from '../../utils/validations.helper';
import Input from '../../components/inputs/Input';
import Button from '../../components/inputs/Button';
import { useCallback, useEffect, useState } from 'react';
import { useLoginMutation } from '../../state/api/apiMutationSlice';
import { toast } from 'sonner';
import { AppDispatch } from '../../state/store';
import { useDispatch } from 'react-redux';
import { setSession } from '../../state/features/authSlice';
import { ErrorResponse, Link, Navigate, useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/state/hooks';

import { LuEye, LuEyeOff } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const Login = () => {
  const { token, user } = useAppSelector((state) => state.auth);
  const { t } = useI18n();

  const {
    handleSubmit,
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useForm({ defaultValues: { email: '', password: '' } });

  // Last line of defence for autofill that fires no event at all: read what
  // the fields actually hold when the form is submitted (FIX-9).
  const syncFromDom = (form: HTMLFormElement) => {
    for (const name of ['email', 'password'] as const) {
      const element = form.elements.namedItem(name);
      if (element instanceof HTMLInputElement && element.value !== getValues(name)) {
        setValue(name, element.value);
      }
    }
  };

  const [login, { data, error, isLoading, isError, isSuccess, reset }] = useLoginMutation();
  const isRefused =
    isError && (error as { data?: { errorCode?: string } })?.data?.errorCode === 'auth.signInFailed';
  const dispatch: AppDispatch = useDispatch();
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const openSession = useCallback(
    (session: unknown) => {
      toast.success(t('auth.login.success'));
      dispatch(setSession(session));
      navigate('/dashboard', { replace: true });
    },
    [dispatch, navigate, t],
  );

  const onSubmit = (formData: FieldValues) => {
    login({ email: formData.email, password: formData.password });
  };

  useEffect(() => {
    // A refused sign-in is explained in the form.
    if (isError && !isRefused) {
      toast.error((error as ErrorResponse)?.data?.message || t('auth.login.failure'));
    }

    if (isSuccess && !data?.data?.mfaRequired) openSession(data?.data);
  }, [data, error, isError, isRefused, isSuccess, openSession, t]);

  if (token && user?.id) {
    return <Navigate to="/dashboard" replace />;
  }

  if (isSuccess && data?.data?.mfaRequired) {
    return (
      <AuthLayout>
        <SignInCode
          challenge={data.data.challenge}
          onSignedIn={openSession}
          onRestart={(reason) => {
            if (reason) toast.error(reason);
            setValue('password', '');
            reset();
          }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
          <h1 className="type-page-title">
            {t('auth.login.title')}
          </h1>
          <p className="mt-2 type-body text-(--muted)">
            {t('auth.login.description')}
          </p>

          <form
            className="mt-6 flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              syncFromDom(event.currentTarget);
              return handleSubmit(onSubmit)(event);
            }}
          >
            <Controller
              control={control}
              name="email"
              rules={{
                required: t('auth.emailRequired'),
                validate: (value) => validateInputs(value, 'email') || t('auth.emailInvalid'),
              }}
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Input
                    type="email"
                    autoComplete="username"
                    label={t('auth.email')}
                    required
                    placeholder={t('auth.emailPlaceholder')}
                    {...field}
                  />
                  {errors?.email && (
                    <p className="type-meta text-(--danger)">{String(errors?.email?.message)}</p>
                  )}
                </div>
              )}
            />

            <Controller
              name="password"
              rules={{ required: t('auth.passwordRequired') }}
              control={control}
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder={t('auth.passwordPlaceholder')}
                    label={t('auth.password')}
                    suffixIcon={showPassword ? LuEyeOff : LuEye}
                    suffixIconHandler={(event) => {
                      event.preventDefault();
                      setShowPassword(!showPassword);
                    }}
                    {...field}
                  />
                  {errors?.password && (
                    <p className="type-meta text-(--danger)">{String(errors?.password?.message)}</p>
                  )}
                </div>
              )}
            />

            {isRefused && (
              <div role="alert" className="rounded-md bg-(--warning-soft) px-4 py-3 type-body text-(--ink)">
                <p>{t('auth.login.refused')}</p>
                <p className="mt-1 text-(--muted)">{t('auth.login.refusedHelp')}</p>
              </div>
            )}

            <div className="flex justify-end">
              <Link
                to="/auth/forgot-password"
                className="link-sweep text-(--signal)"
              >
                {t('auth.login.forgot')}
              </Link>
            </div>

            <Button
              primary
              submit
              size="lg" className="w-full"
              isLoading={isLoading}
              disabled={isLoading}
            >
              {t('nav.signIn')}
            </Button>
          </form>

          <p className="mt-6 text-center type-body text-(--muted)">
            {t('auth.login.noAccount')}{' '}
            <Link to="/auth/signup" className="link-sweep text-(--signal)">
              {t('nav.createAccount')}
            </Link>
          </p>
    </AuthLayout>
  );
};

export default Login;
