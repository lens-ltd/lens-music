import { useState } from 'react';
import AuthLayout from '@/components/layout/AuthLayout';
import { Controller, useForm } from 'react-hook-form';
import { ErrorResponse, Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import Input from '@/components/inputs/Input';
import Button from '@/components/inputs/Button';
import Loader from '@/components/inputs/Loader';
import {
  useCompleteInvitationMutation,
  useValidateInvitationTokenQuery,
} from '@/state/api/apiMutationSlice';
import { setSession } from '@/state/features/authSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';

import { LuEye, LuEyeOff } from 'react-icons/lu';
import PhoneField from "@/components/inputs/PhoneField";
import { phoneRules } from "@/utils/phone.helper";
import { useI18n } from '@/i18n/i18n';

const CompleteInvitation = () => {
  const { token } = useParams();
  const { t } = useI18n();
  const { token: authToken, user: authUser } = useAppSelector((state) => state.auth);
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
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    },
  });

  const validationState = useValidateInvitationTokenQuery(
    { token: token as string },
    { skip: !token },
  );
  const [completeInvitation, completionState] = useCompleteInvitationMutation();

  const invitationUnavailable = validationState.isError || (!token && !validationState.isLoading);

  if (authToken && authUser?.id) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (formData: {
    name: string;
    phoneNumber?: string;
    password: string;
  }) => {
    if (!token) return;

    try {
      const response = await completeInvitation({
        token,
        name: formData.name,
        phoneNumber: formData.phoneNumber || undefined,
        password: formData.password,
      }).unwrap();
      dispatch(setSession(response.data));
      toast.success(t('auth.invitation.completeSuccess'));
      navigate('/dashboard', { replace: true });
    } catch (error) {
      toast.error(
        (error as ErrorResponse)?.data?.message ||
          t('auth.invitation.completeFailure'),
      );
    }
  };

  return (
    <AuthLayout widthClassName="max-w-[560px]">
          <h1 className="type-page-title text-2xl">
            {t('auth.invitation.completeTitle')}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-(--muted)">
            {t('auth.invitation.completeDescription')}
          </p>

          {validationState.isLoading ? (
            <div className="mt-8 flex justify-center"><Loader /></div>
          ) : invitationUnavailable ? (
            <div className="mt-8 rounded-(--radius-card) bg-(--danger-soft) p-4 text-[13px] text-(--danger)">
              {t('auth.invitation.invalid')}
            </div>
          ) : (
            <>
              <div className="mt-6 card-quiet p-4">
                <p className="type-meta">{t('auth.invitation.invitedEmail')}</p>
                <p className="mt-2 text-[14px] text-(--ink) font-normal">{validationState.data?.data?.email}</p>
              </div>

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

                <Button primary submit disabled={completionState.isLoading} isLoading={completionState.isLoading} className="w-full py-3 text-[13px] font-normal">
                  {t('auth.invitation.complete')}
                </Button>
              </form>
            </>
          )}
    </AuthLayout>
  );
};

export default CompleteInvitation;
