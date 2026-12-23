import { useEffect, useState } from "react";
import AuthLayout from '@/components/layout/AuthLayout';
import { Controller, useForm } from "react-hook-form";
import { ErrorResponse, Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Input from "@/components/inputs/Input";
import Button from "@/components/inputs/Button";
import Loader from "@/components/inputs/Loader";
import {
  useConfirmPasswordResetMutation,
  useValidatePasswordResetTokenMutation,
} from "@/state/api/apiMutationSlice";

import { LuEye, LuEyeOff } from 'react-icons/lu';
import { useLinkToken } from '@/hooks/auth/useLinkToken';
import { newPasswordRule, passwordRefusal } from '@/utils/password.helper';
import { useI18n } from '@/i18n/i18n';

const ResetPassword = () => {
  const token = useLinkToken('/auth/reset-password');
  const { t } = useI18n();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    handleSubmit,
    control,
    watch,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: { password: "", confirmPassword: "" } });

  const [validateToken, validationState] =
    useValidatePasswordResetTokenMutation();
  const [confirmReset, confirmationState] = useConfirmPasswordResetMutation();

  useEffect(() => {
    if (token) {
      validateToken({ token });
    }
  }, [token, validateToken]);

  useEffect(() => {
    if (validationState.isError) {
      toast.error(
        (validationState.error as ErrorResponse)?.data?.message ||
          t('auth.reset.invalid'),
      );
    }
  }, [validationState.error, validationState.isError, t]);

  useEffect(() => {
    if (confirmationState.isSuccess) {
      toast.success(t('auth.reset.success'));
      navigate("/auth/login");
    }

    if (confirmationState.isError) {
      const refusal = passwordRefusal(confirmationState.error, t);
      if (refusal) {
        setError("password", { message: refusal }, { shouldFocus: true });
        return;
      }
      toast.error(
        (confirmationState.error as ErrorResponse)?.data?.message ||
          t('auth.reset.failure'),
      );
    }
  }, [
    confirmationState.error,
    confirmationState.isError,
    confirmationState.isSuccess,
    navigate,
    setError,
    t,
  ]);

  const unavailable =
    validationState.isError || (!token && !validationState.isLoading);

  return (
    <AuthLayout>
          <h1 className="type-page-title">
            {t('auth.reset.title')}
          </h1>
          <p className="mt-2 type-body text-(--muted)">
            {t('auth.reset.description')}
          </p>

          {validationState.isLoading ? (
            <div className="mt-8 flex justify-center">
              <Loader />
            </div>
          ) : unavailable ? (
            <div className="mt-8 rounded-(--radius-card) bg-(--danger-soft) p-4 type-body text-(--danger)">
              {t('auth.reset.invalid')}
            </div>
          ) : (
            <form
              className="mt-6 flex flex-col gap-4"
              onSubmit={handleSubmit(
                (data) =>
                  token && confirmReset({ token, password: data.password }),
              )}
            >
              <Controller
                control={control}
                name="password"
                rules={{
                  required: t('auth.passwordRequired'),
                  validate: newPasswordRule(t),
                }}
                render={({ field }) => (
                  <Input
                    label={t('auth.reset.newPassword')}
                    required
                    placeholder={t('auth.reset.newPlaceholder')}
                    type={showPassword ? "text" : "password"}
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
                  validate: (value) =>
                    value === watch("password") || t('auth.passwordMismatch'),
                }}
                render={({ field }) => (
                  <Input
                    label={t('auth.reset.confirm')}
                    required
                    placeholder={t('auth.reset.confirmPlaceholder')}
                    type={showPassword ? "text" : "password"}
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

              <Button
                primary
                submit
                isLoading={confirmationState.isLoading}
                size="lg"
                className="w-full"
              >
                {t('auth.reset.save')}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center type-body text-(--muted)">
            <Link
              to="/auth/login"
              className="link-sweep text-(--signal)"
            >
              {t('auth.forgot.return')}
            </Link>
          </p>
    </AuthLayout>
  );
};

export default ResetPassword;
