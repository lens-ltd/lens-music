import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import UserLayout from "@/containers/UserLayout";
import { useCreateContributorMutation } from "@/state/api/apiMutationSlice";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  buildContributorPayload,
  ContributorFormValues,
  getContributorFormDefaults,
} from "./contributorForm";
import ContributorFormFields from "./ContributorFormFields";
import { getContributorName } from "./contributorForm";
import PageHeader from "@/components/layout/PageHeader";
import { useI18n } from "@/i18n/i18n";
import { Contributor } from "@/types/models/contributor.types";
import { useLazyFetchContributorsQuery } from "@/state/api/apiQuerySlice";

const CreateContributorPage = () => {
  const { t } = useI18n();

  // NAVIGATION
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // REACT HOOK FORM
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ContributorFormValues>({
    defaultValues: getContributorFormDefaults(),
  });

  // BELONGS TO GROUP CHECKBOX
  const [belongsToGroup, setBelongsToGroup] = useState(false);

  // FETCH CONTRIBUTORS FOR PARENT SELECTION
  const [fetchContributors, { data: contributorsData }] =
    useLazyFetchContributorsQuery();

  useEffect(() => {
    if (belongsToGroup) {
      fetchContributors({ page: 0, size: 100 });
    } else {
      setValue("parentContributorId", undefined);
    }
  }, [belongsToGroup, fetchContributors, setValue]);

  const parentContributorOptions = (
    (contributorsData?.data?.rows as Contributor[]) || []
  ).map((c) => ({
    label: getContributorName(c),
    value: c.id,
  }));

  // CREATE CONTRIBUTOR
  const [
    createContributor,
    {
      isLoading,
      isSuccess,
      isError,
      error,
      data,
      reset: resetCreateContributor,
    },
  ] = useCreateContributorMutation();

  // HANDLE FORM SUBMISSION
  useEffect(() => {
    if (isError) {
      const errorMessage =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.contributors.form.createError");
      toast.error(errorMessage);
    }

    if (isSuccess) {
      toast.success(data?.message || t("pages.contributors.form.created"));
      reset();
      resetCreateContributor();
      if (searchParams.get("redirect")) {
        if (["CLOSE_TAB"].includes(searchParams.get("redirect") as string)) {
          // close tab
          window.open("", "_self", "");
          window.close();
        } else {
          navigate(searchParams.get("redirect") as string);
        }
        navigate(searchParams.get("redirect") as string);
      } else {
        navigate("/contributors");
      }
    }
  }, [
    data?.message,
    error,
    isError,
    isSuccess,
    navigate,
    reset,
    resetCreateContributor,
    searchParams,
    t,
  ]);

  // HANDLE FORM SUBMISSION
  const onSubmit = handleSubmit((formValues) => {
    createContributor(buildContributorPayload(formValues));
  });

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.contributors"), to: "/contributors" },
        { label: t("create.contributor") },
      ]}
    >
      <PageHeader
        title={t("create.contributor")}
        description={t("pages.contributors.form.createDescription")}
      />
      <form
        className="flex w-full flex-col gap-8"
        onSubmit={onSubmit}
        noValidate
      >
        <ContributorFormFields
          control={control}
          errors={errors}
          belongsToGroup={belongsToGroup}
          onBelongsToGroupChange={setBelongsToGroup}
          parentContributorOptions={parentContributorOptions}
        />
        <ActionRow>
          <Button
            size="lg"
            onClick={(event) => {
              event.preventDefault();
              navigate(-1);
            }}
          >
            {t("pages.contributors.cancel")}
          </Button>
          <Button primary submit size="lg" isLoading={isLoading}>
            {t("pages.contributors.form.save")}
          </Button>
        </ActionRow>
      </form>
    </UserLayout>
  );
};

export default CreateContributorPage;
