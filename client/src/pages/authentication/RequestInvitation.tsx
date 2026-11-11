import { useEffect } from "react";
import AuthLayout from '@/components/layout/AuthLayout';
import { Controller, useForm } from "react-hook-form";
import { ErrorResponse, Link, Navigate } from "react-router-dom";
import { toast } from "sonner";
import Input from "@/components/inputs/Input";
import Button from "@/components/inputs/Button";
import { useRequestInvitationMutation } from "@/state/api/apiMutationSlice";
import { useAppSelector } from "@/state/hooks";
import { validateInputs } from "@/utils/validations.helper";
import PhoneField from "@/components/inputs/PhoneField";
import { phoneRules } from "@/utils/phone.helper";
import { useI18n } from '@/i18n/i18n';

type RequestInvitationForm = {
  name: string;
  email: string;
  phoneNumber: string;
};

const RequestInvitation = () => {
  const { token: authToken, user: authUser } = useAppSelector((state) => state.auth);
  const { t } = useI18n();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RequestInvitationForm>({
    defaultValues: {
      name: "",
      email: "",
      phoneNumber: "",
    },
  });

  const [requestInvitation, requestState] = useRequestInvitationMutation();

  useEffect(() => {
    if (requestState.isSuccess) {
      toast.success(
        requestState.data?.message ||
          t('auth.invitation.requestSuccess'),
      );
      reset();
    }

    if (requestState.isError) {
      toast.error(
        (requestState.error as ErrorResponse)?.data?.message ||
          t('auth.invitation.requestFailure'),
      );
    }
  }, [
    requestState.data?.message,
    requestState.error,
    requestState.isError,
    requestState.isSuccess,
    reset,
    t,
  ]);

  if (authToken && authUser?.id) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = (formData: RequestInvitationForm) => {
    requestInvitation({
      name: formData.name.trim(),
      email: formData.email.trim().toLowerCase(),
      phoneNumber: formData.phoneNumber.trim() || undefined,
    });
  };

  return (
    <AuthLayout widthClassName="max-w-[440px]">
          <h1 className="type-page-title text-2xl">
            {t('auth.invitation.requestTitle')}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-(--muted)">
            {t('auth.invitation.requestDescription')}
          </p>

          <form
            className="mt-6 flex flex-col gap-4"
            onSubmit={handleSubmit(onSubmit)}
          >
            <Controller
              control={control}
              name="name"
              rules={{ required: t('auth.nameRequired') }}
              render={({ field }) => (
                <Input
                  label={t('auth.fullName')}
                  required
                  placeholder={t('auth.namePlaceholder')}
                  {...field}
                  errorMessage={errors.name?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="email"
              rules={{
                required: t('auth.emailRequired'),
                validate: (value) =>
                  validateInputs(value, "email") || t('auth.emailInvalid'),
              }}
              render={({ field }) => (
                <Input
                  label={t('auth.email')}
                  required
                  placeholder={t('auth.emailPlaceholder')}
                  {...field}
                  errorMessage={errors.email?.message}
                />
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

            <Button
              primary
              submit
              isLoading={requestState.isLoading}
              className="w-full py-3 text-[13px] shadow-none mt-1"
            >
              {t('auth.invitation.submit')}
            </Button>
          </form>

          <p className="mt-5 text-center text-(--muted) font-normal">
            {t('auth.invitation.already')}{" "}
            <Link
              to="/auth/login"
              className="link-sweep type-body-sm text-(--signal)"
            >
              {t('nav.signIn')}
            </Link>
          </p>
    </AuthLayout>
  );
};

export default RequestInvitation;
