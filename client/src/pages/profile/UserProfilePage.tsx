import { ActionRow } from "@/components/layout/PageFooter";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import Button from "@/components/inputs/Button";
import Input from "@/components/inputs/Input";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import PhoneField from "@/components/inputs/PhoneField";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import UserLayout from "@/containers/UserLayout";
import { useI18n } from "@/i18n/i18n";
import PermissionGroups from "@/pages/roles/PermissionGroups";
import { useUpdateProfileMutation } from "@/state/api/apiMutationSlice";
import { setUser } from "@/state/features/authSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useFetchPermissionAreasQuery } from "@/state/api/apiQuerySlice";
import {
  PHONE_INVALID_MESSAGE,
  formatPhone,
  isPhoneValid,
} from "@/utils/phone.helper";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { useState } from "react";
import { toast } from "sonner";

const UserProfilePage = () => {
  const { t } = useI18n();
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const [updateProfile, { isLoading }] = useUpdateProfileMutation();
  const [isEditing, setIsEditing] = useState(false);
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [formData, setFormData] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phoneNumber: user?.phoneNumber || "",
    country: user?.country || "",
    currentPassword: "",
  });

  const emailChanged =
    formData.email.trim().toLowerCase() !== user?.email?.toLowerCase();

  const handleSave = async () => {
    if (!isPhoneValid(formData.phoneNumber)) {
      setPhoneError(PHONE_INVALID_MESSAGE);
      return;
    }

    if (emailChanged && !formData.currentPassword) {
      toast.error(t("pages.profile.toast.passwordRequired"));
      return;
    }

    try {
      const response = await updateProfile({
        name: formData.name,
        email: formData.email,
        phoneNumber: formData.phoneNumber,
        country: formData.country,
        currentPassword: emailChanged ? formData.currentPassword : undefined,
      }).unwrap();
      dispatch(setUser(response.data.user));
      setFormData((current) => ({ ...current, currentPassword: "" }));
      setIsEditing(false);
      toast.success(response.message || t("pages.profile.toast.saved"));
    } catch (error) {
      toast.error(
        (error as { data?: { message?: string } })?.data?.message ||
          t("pages.profile.toast.error"),
      );
    }
  };

  const handleCancel = () => {
    setFormData({
      name: user?.name || "",
      email: user?.email || "",
      phoneNumber: user?.phoneNumber || "",
      country: user?.country || "",
      currentPassword: "",
    });
    setPhoneError(undefined);
    setIsEditing(false);
  };

  const permissions = user?.permissions ?? [];
  const { data: areas } = useFetchPermissionAreasQuery();

  return (
    <UserLayout>
      <PageHeader
        title={t("pages.profile.title")}
        description={t("pages.profile.description")}
        action={
          !isEditing && (
            <Button primary onClick={() => setIsEditing(true)}>
              {t("pages.profile.edit")}
            </Button>
          )
        }
      />
      <div className="flex w-full flex-col gap-8">
        <SectionCard
          variant="open"
          title={t("pages.profile.section.profile")}
          description={t("pages.profile.section.profileDescription")}
        >
          {user?.avatarUrl && (
            <img
              src={user.avatarUrl}
              alt=""
              className="mb-4 size-12 rounded-full object-cover"
            />
          )}
          {isEditing ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("pages.profile.field.name")}
                required
                autoComplete="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
              {/* An empty value is sent as "", which the API stores as no number. */}
              <PhoneField
                label={t("pages.profile.field.phone")}
                name="profile-phone-number"
                value={formData.phoneNumber}
                onChange={(phoneNumber) => {
                  setPhoneError(undefined);
                  setFormData((current) => ({ ...current, phoneNumber }));
                }}
                errorMessage={phoneError}
              />
              <Input
                label={t("pages.profile.field.country")}
                autoComplete="country-name"
                value={formData.country}
                onChange={(e) =>
                  setFormData({ ...formData, country: e.target.value })
                }
              />
            </div>
          ) : (
            <KeyValueList>
              <KeyValuePair
                keyText="name"
                label={t("pages.profile.field.name")}
                valueText={user?.name}
              />
              <KeyValuePair
                keyText="phoneNumber"
                label={t("pages.profile.field.phone")}
                valueText={formatPhone(user?.phoneNumber)}
              />
              <KeyValuePair
                keyText="country"
                label={t("pages.profile.field.country")}
                valueText={user?.country}
              />
              {user?.dateOfBirth && (
                <KeyValuePair
                  keyText="birthDate"
                  label={t("pages.profile.field.dateOfBirth")}
                  valueText={formatDate(user.dateOfBirth, "D MMM YYYY")}
                />
              )}
              {user?.gender && (
                <KeyValuePair
                  keyText="gender"
                  label={t("pages.profile.field.gender")}
                  valueText={capitalizeString(user.gender)}
                />
              )}
            </KeyValueList>
          )}
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.profile.section.security")}
          description={t("pages.profile.section.securityDescription")}
          action={!isEditing && <Button route="/profile/security">{t("pages.profile.openSecurity")}</Button>}
        >
          {isEditing ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("pages.profile.field.email")}
                required
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
              />
              {emailChanged && (
                <div className="flex flex-col gap-1.5">
                  <Input
                    label={t("pages.profile.field.currentPassword")}
                    required
                    type="password"
                    autoComplete="current-password"
                    value={formData.currentPassword}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        currentPassword: e.target.value,
                      })
                    }
                  />
                  <p className="field-help">
                    {t("pages.profile.field.currentPasswordHelp")}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <KeyValueList>
              <KeyValuePair
                keyText="email"
                label={t("pages.profile.field.email")}
                valueText={user?.email}
              />
              <KeyValuePair
                keyText="role"
                label={t("pages.profile.field.role")}
                valueText={(user?.roles ?? [])
                  .map((role: { name: string }) => capitalizeString(role.name))
                  .join(", ")}
                emptyText={t("pages.profile.noRole")}
              />
              <KeyValuePair
                keyText="accountStatus"
                label={t("pages.profile.field.status")}
                valueText={<StatusBadge status={user?.status || "ACTIVE"} />}
              />
            </KeyValueList>
          )}
        </SectionCard>

        {isEditing ? (
          <ActionRow>
            <Button onClick={handleCancel}>{t("pages.profile.cancel")}</Button>
            <Button
              primary
              onClick={handleSave}
              disabled={isLoading}
              isLoading={isLoading}
            >
              {t("pages.profile.save")}
            </Button>
          </ActionRow>
        ) : (
          permissions.length > 0 && (
            <SectionCard
              variant="open"
              title={t("pages.profile.section.permissions")}
              description={t("pages.profile.section.permissionsDescription")}
            >
              <PermissionGroups areas={areas?.data ?? []} granted={permissions} />
            </SectionCard>
          )
        )}
      </div>
    </UserLayout>
  );
};

export default UserProfilePage;
