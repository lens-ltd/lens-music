import { useState } from 'react';
import AuthLayout from '@/components/layout/AuthLayout';
import { Controller, useForm } from 'react-hook-form';
import { ErrorResponse, Link, Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import Input from '@/components/inputs/Input';
import Button from '@/components/inputs/Button';
import { useRegisterMutation } from '@/state/api/apiMutationSlice';
import { setSession } from '@/state/features/authSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import { validateInputs } from '@/utils/validations.helper';

import { LuEye, LuEyeOff } from 'react-icons/lu';
import PhoneField from "@/components/inputs/PhoneField";
import { phoneRules } from "@/utils/phone.helper";
import { useI18n } from '@/i18n/i18n';

const SignUp = () => {
  const { token: authToken, user: authUser } = useAppSelector((state) => state.auth);
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    handleSubmit,
    control,
    watch,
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
      const response = await register({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phoneNumber: formData.phoneNumber?.trim() || undefined,
        password: formData.password,
      }).unwrap();
      dispatch(setSession(response.data));
      toast.success(t('auth.signup.success'));
      navigate('/dashboard', { replace: true });
    } catch (error) {
      toast.error(
        (error as ErrorResponse)?.data?.message ||
          t('auth.signup.failure'),
      );
    }
  };

  return (
    <AuthLayout widthClassName="max-w-[560px]">
          <h1 className="type-page-title text-2xl">
            {t('auth.signup.title')}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-(--muted)">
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
                minLength: { value: 8, message: t('auth.passwordMin') },
              }}
              render={({ field }) => (
                <Input
                  label={t('auth.password')}
                  required
                  placeholder={t('auth.passwordCreate')}
                  type={showPassword ? 'text' : 'password'}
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
                minLength: { value: 8, message: t('auth.passwordMin') },
                validate: (value) => value === watch('password') || t('auth.passwordMismatch'),
              }}
              render={({ field }) => (
                <Input
                  label={t('auth.passwordConfirm')}
                  required
                  placeholder={t('auth.passwordConfirmPlaceholder')}
                  type={showPassword ? 'text' : 'password'}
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

            <Button primary submit disabled={registerState.isLoading} isLoading={registerState.isLoading} className="w-full py-3 text-[13px] font-normal">
              {t('nav.createAccount')}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <p className="text-xs text-(--muted) font-normal">
              {t('auth.signup.already')}
            </p>
            <Link
              to="/auth/login"
              className="mt-2 inline-flex text-[13px] text-(--signal) hover:underline font-normal"
            >
              {t('nav.signIn')}
            </Link>
          </div>
    </AuthLayout>
  );
};

export default SignUp;
