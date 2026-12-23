import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import UserLayout from "@/containers/UserLayout";
import { useGetContributor } from "@/hooks/contributors/contributor.hooks";
import { useUpdateContributorMutation } from "@/state/api/apiMutationSlice";
import { useAppSelector } from "@/state/hooks";
import { UUID } from "@/types/common.types";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { LuTriangleAlert } from "react-icons/lu";
import { useCan } from "@/hooks/auth/useCan";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  buildContributorPayload,
  endsVerification,
  ContributorFormValues,
  getContributorFormDefaults,
} from "./contributorForm";
import ContributorFormFields from "./ContributorFormFields";
import { getContributorName } from "./contributorForm";
import PageHeader from "@/components/layout/PageHeader";
import { useI18n } from "@/i18n/i18n";
import { Contributor } from "@/types/models/contributor.types";
import { useLazyFetchContributorsQuery } from "@/state/api/apiQuerySlice";

const UpdateContributorPage = () => {
  // STATE
  const { contributor } = useAppSelector((state) => state.contributor);

  const { t } = useI18n();

  // NAVIGATION
  const navigate = useNavigate();
  const { id } = useParams<{ id: UUID }>();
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

  // WARN BEFORE A CHANGE THAT ENDS THE VERIFICATION
  const can = useCan();
  const values = useWatch({ control });
  const willEndVerification =
    contributor?.id === id &&
    !can("VERIFY_CONTRIBUTOR") &&
    endsVerification(contributor, values);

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
  )
    .filter((c) => c.id !== id)
    .map((c) => ({
      label: getContributorName(c),
      value: c.id,
    }));

  // FETCH CONTRIBUTOR
  const { getContributor, isFetching } = useGetContributor();

  // UPDATE CONTRIBUTOR
  const [
    updateContributor,
    {
      isLoading,
      isSuccess,
      isError,
      error,
      data,
      reset: resetUpdateContributor,
    },
  ] = useUpdateContributorMutation();

  useEffect(() => {
    if (id) {
      getContributor({ id });
    }
  }, [getContributor, id]);

  // SET FORM DEFAULTS
  useEffect(() => {
    if (contributor) {
      reset(getContributorFormDefaults(contributor));
    }
  }, [contributor, reset]);

  // HANDLE ERROR
  useEffect(() => {
    if (isError) {
      const errorMessage =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.contributors.form.updateError");
      toast.error(errorMessage);
    }

    // HANDLE SUCCESS
    if (isSuccess) {
      toast.success(data?.message || t("pages.contributors.form.updated"));
      resetUpdateContributor();
      if (searchParams.get("redirect")) {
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
    resetUpdateContributor,
    searchParams,
    t,
  ]);

  // HANDLE FORM SUBMISSION
  const onSubmit = handleSubmit((formValues) => {
    if (!id) {
      toast.error(t("pages.contributors.toast.idMissing"));
      return;
    }

    updateContributor({
      id,
      body: buildContributorPayload(formValues),
    });
  });

  const contributorName =
    contributor?.id === id ? getContributorName(contributor) : "";

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.contributors"), to: "/contributors" },
        {
          label:
            contributorName || t("pages.contributors.details.fallbackTitle"),
          to: `/contributors/${id}`,
        },
        { label: t("pages.contributors.form.updateTitle") },
      ]}
    >
      <PageHeader
        title={t("pages.contributors.form.updateTitle")}
        description={t("pages.contributors.form.updateDescription")}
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
        {willEndVerification && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-md bg-(--warning-soft) px-4 py-3 type-body text-(--ink)"
          >
            <LuTriangleAlert className="mt-0.5 size-4 shrink-0 text-(--warning)" aria-hidden="true" />
            <span>{t("pages.contributors.form.endsVerification")}</span>
          </p>
        )}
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
          <Button primary submit size="lg" isLoading={isLoading || isFetching}>
            {t("pages.contributors.form.saveChanges")}
          </Button>
        </ActionRow>
      </form>
    </UserLayout>
  );
};

export default UpdateContributorPage;
