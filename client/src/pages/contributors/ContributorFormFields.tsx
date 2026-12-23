import Combobox from "@/components/inputs/Combobox";
import Input from "@/components/inputs/Input";
import PhoneField from "@/components/inputs/PhoneField";
import SectionCard from "@/components/layout/SectionCard";
import { Checkbox } from "@/components/ui/checkbox";
import { COUNTRIES_LIST } from "@/constants/countries.constants";
import type { useServerOptions } from "@/hooks/common/serverOptions.hooks";
import { useI18n } from "@/i18n/i18n";
import {
  ContributorProfileLinkType,
  ContributorType,
  UserStatus,
} from "@/types/models/contributor.types";
import { phoneRules } from "@/utils/phone.helper";
import { capitalizeString } from "@/utils/strings.helper";
import { completeWebAddress, isProfileLink } from "@/utils/webAddress.helper";
import { useMemo } from "react";
import { Control, Controller, FieldErrors } from "react-hook-form";
import {
  contributorGenderOptions,
  ContributorFormValues,
  socialProfileFields,
  storeProfileFields,
} from "./contributorForm";

interface ContributorFormFieldsProps {
  control: Control<ContributorFormValues>;
  errors: FieldErrors<ContributorFormValues>;
  belongsToGroup: boolean;
  onBelongsToGroupChange: (belongs: boolean) => void;
  groups: ReturnType<typeof useServerOptions>;
}

const gridClassName = "grid w-full grid-cols-1 gap-4 sm:grid-cols-2";

/** The sections shared by the create and update contributor forms. */
const ContributorFormFields = ({
  control,
  errors,
  belongsToGroup,
  onBelongsToGroupChange,
  groups,
}: ContributorFormFieldsProps) => {
  const { t } = useI18n();

  const countryOptions = useMemo(
    () =>
      COUNTRIES_LIST.map((country) => ({
        label: capitalizeString(country?.name),
        value: country?.code,
      })),
    [],
  );
  const genderOptions = contributorGenderOptions.map((option) => ({
    value: option.value,
    label: t(`pages.contributors.gender.${option.value.toLowerCase()}`),
  }));
  const statusOptions = Object.values(UserStatus).map((value) => ({
    value,
    label: t(`status.${value.toLowerCase()}`),
  }));
  const typeOptions = Object.values(ContributorType).map((value) => ({
    value,
    label: t(`pages.contributors.type.${value.toLowerCase()}`),
  }));

  const profileLinkRule = (value?: string) =>
    !value?.trim() ||
    isProfileLink(completeWebAddress(value)) ||
    t("pages.contributors.form.linkInvalid");

  return (
    <>
      <SectionCard
        variant="open"
        title={t("pages.contributors.form.section.profile")}
        description={t("pages.contributors.form.section.profileDescription")}
      >
        <fieldset className={gridClassName}>
          <Controller
            name="displayName"
            control={control}
            rules={{
              required: t("pages.contributors.form.displayNameRequired"),
            }}
            render={({ field }) => (
              <Input
                label={t("pages.contributors.field.displayName")}
                placeholder={t("pages.contributors.form.displayNamePlaceholder")}
                {...field}
                errorMessage={errors?.displayName?.message}
                required
              />
            )}
          />
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <Input
                label={t("pages.contributors.field.fullName")}
                placeholder={t("pages.contributors.form.fullNamePlaceholder")}
                {...field}
                errorMessage={errors?.name?.message}
              />
            )}
          />
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Combobox
                label={t("pages.contributors.field.type")}
                placeholder={t("pages.contributors.form.typePlaceholder")}
                {...field}
                options={typeOptions}
                required
                errorMessage={errors?.type?.message}
              />
            )}
          />
          <Controller
            name="status"
            control={control}
            render={({ field }) => (
              <Combobox
                label={t("pages.contributors.field.status")}
                placeholder={t("pages.contributors.form.statusPlaceholder")}
                {...field}
                options={statusOptions}
                required
                errorMessage={errors?.status?.message}
              />
            )}
          />
          <Controller
            name="email"
            control={control}
            rules={{
              pattern: {
                value: /^\S+@\S+\.\S+$/,
                message: t("pages.contributors.form.emailInvalid"),
              },
            }}
            render={({ field }) => (
              <Input
                label={t("pages.contributors.field.email")}
                placeholder="name@example.com"
                type="email"
                {...field}
                errorMessage={errors?.email?.message}
              />
            )}
          />
          <Controller
            name="phoneNumber"
            control={control}
            rules={phoneRules}
            render={({ field }) => (
              <PhoneField
                label={t("pages.contributors.field.phone")}
                {...field}
                errorMessage={errors.phoneNumber?.message}
              />
            )}
          />
          <Controller
            name="country"
            control={control}
            render={({ field }) => (
              <Combobox
                label={t("pages.contributors.field.country")}
                placeholder={t("pages.contributors.form.countryPlaceholder")}
                {...field}
                options={countryOptions}
                errorMessage={errors?.country?.message}
              />
            )}
          />
          <Controller
            name="gender"
            control={control}
            render={({ field }) => (
              <Combobox
                label={t("pages.contributors.field.gender")}
                placeholder={t("pages.contributors.form.genderPlaceholder")}
                {...field}
                options={genderOptions}
                errorMessage={errors?.gender?.message}
              />
            )}
          />
          <Controller
            name="dateOfBirth"
            control={control}
            render={({ field }) => (
              <Input
                label={t("pages.contributors.field.dateOfBirth")}
                placeholder={t("pages.contributors.form.dobPlaceholder")}
                type="date"
                value={field.value}
                onChange={field.onChange}
                errorMessage={errors?.dateOfBirth?.message}
                toDate={new Date()}
              />
            )}
          />
        </fieldset>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t("pages.contributors.form.section.group")}
        description={t("pages.contributors.form.section.groupDescription")}
        bodyClassName="flex flex-col gap-4"
      >
        <label className="flex w-fit cursor-pointer items-center gap-2">
          <Checkbox
            checked={belongsToGroup}
            onCheckedChange={(checked) =>
              onBelongsToGroupChange(checked === true)
            }
          />
          <span className="type-body text-(--ink)">
            {t("pages.contributors.form.belongsToGroup")}
          </span>
        </label>

        {belongsToGroup && (
          <fieldset className={gridClassName}>
            <Controller
              name="parentContributorId"
              control={control}
              render={({ field }) => (
                <Combobox
                  label={t("pages.contributors.form.section.group")}
                  placeholder={t(
                    "pages.contributors.form.parentGroupPlaceholder",
                  )}
                  {...field}
                  options={groups.options}
                  onSearchChange={groups.onSearchChange}
                  triggerLabel={groups.labelOf(field.value)}
                  errorMessage={errors?.parentContributorId?.message}
                />
              )}
            />
          </fieldset>
        )}
      </SectionCard>

      <SectionCard
        variant="open"
        title={t("pages.contributors.form.section.social")}
        description={t("pages.contributors.form.section.socialDescription")}
      >
        <fieldset className={gridClassName}>
          {socialProfileFields.map((field) => (
            <Controller
              key={field.name}
              name={field.name}
              control={control}
              rules={{ validate: profileLinkRule }}
              render={({ field: controllerField }) => (
                <Input
                  label={
                    field.type === ContributorProfileLinkType.WEBSITE
                      ? t("pages.contributors.field.website")
                      : field.label
                  }
                  placeholder={field.placeholder}
                  {...controllerField}
                  errorMessage={errors?.[field.name]?.message}
                />
              )}
            />
          ))}
        </fieldset>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t("pages.contributors.form.section.stores")}
        description={t("pages.contributors.form.section.storesDescription")}
      >
        <fieldset className={gridClassName}>
          {storeProfileFields.map((field) => (
            <Controller
              key={field.name}
              name={field.name}
              control={control}
              rules={{ validate: profileLinkRule }}
              render={({ field: controllerField }) => (
                <Input
                  label={field.label}
                  placeholder={t("pages.contributors.form.storePlaceholder")}
                  {...controllerField}
                  errorMessage={errors?.[field.name]?.message}
                />
              )}
            />
          ))}
        </fieldset>
      </SectionCard>

      <SectionCard
        variant="open"
        title={t("pages.contributors.form.section.identifiers")}
        description={t(
          "pages.contributors.form.section.identifiersDescription",
        )}
      >
        <fieldset className={gridClassName}>
          {(["ipn", "ipi", "isni"] as const).map((name) => (
            <Controller
              key={name}
              name={name}
              control={control}
              render={({ field }) => (
                <Input
                  label={t(`pages.contributors.field.${name}`)}
                  {...field}
                  errorMessage={errors?.[name]?.message}
                />
              )}
            />
          ))}
        </fieldset>
      </SectionCard>
    </>
  );
};

export default ContributorFormFields;
