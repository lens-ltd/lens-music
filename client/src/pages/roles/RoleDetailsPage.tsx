import Button from "@/components/inputs/Button";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import Loader from "@/components/inputs/Loader";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import UserLayout from "@/containers/UserLayout";
import { useFetchRoleById } from "@/hooks/roles/roles.hooks";
import { useI18n } from "@/i18n/i18n";
import PermissionGroups from "@/pages/roles/PermissionGroups";
import { rolePermissionNames } from "@/pages/roles/permissionAreas";
import { useAppSelector } from "@/state/hooks";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { useParams } from "react-router-dom";
import { useEffect, useMemo } from "react";

const RoleDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const { fetchRoleById, isFetching } = useFetchRoleById();
  const { role } = useAppSelector((state) => state.role);

  useEffect(() => {
    if (id) {
      fetchRoleById({ id });
    }
  }, [id, fetchRoleById]);

  const permissions = useMemo(() => rolePermissionNames(role), [role]);
  const rolesCrumb = { label: t("nav.roles"), to: "/roles" };

  if (isFetching) {
    return (
      <UserLayout breadcrumb={[rolesCrumb]}>
        <div className="flex min-h-[50vh] w-full items-center justify-center">
          <Loader className="text-(--signal)" />
        </div>
      </UserLayout>
    );
  }

  if (!role) {
    return (
      <UserLayout breadcrumb={[rolesCrumb]}>
        <PageHeader
          title={t("pages.roles.notFound")}
          description={t("pages.roles.notFoundBody")}
          action={<Button route="/roles">{t("pages.roles.backToList")}</Button>}
        />
      </UserLayout>
    );
  }

  const roleName = capitalizeString(role.name);

  return (
    <UserLayout breadcrumb={[rolesCrumb, { label: roleName }]}>
      <PageHeader
        title={roleName}
        description={role.description || t("pages.roles.detailsDescription")}
        action={
          <Button primary route={`/roles/${id}/edit`}>
            {t("pages.roles.edit")}
          </Button>
        }
      />
      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard variant="open" title={t("pages.roles.section.details")}>
          <KeyValueList>
            <KeyValuePair
              keyText="created"
              label={t("pages.roles.field.created")}
              valueText={
                role.createdAt
                  ? formatDate(role.createdAt, "D MMM YYYY, HH:mm")
                  : undefined
              }
            />
            <KeyValuePair
              keyText="lastUpdated"
              label={t("pages.roles.field.updated")}
              valueText={
                role.updatedAt
                  ? formatDate(role.updatedAt, "D MMM YYYY, HH:mm")
                  : undefined
              }
            />
          </KeyValueList>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.roles.section.permissions")}
          description={
            permissions.length > 0
              ? t(
                  permissions.length === 1
                    ? "pages.roles.permissions.countOne"
                    : "pages.roles.permissions.count",
                  { count: permissions.length },
                )
              : undefined
          }
        >
          <PermissionGroups granted={permissions} />
        </SectionCard>
      </div>
    </UserLayout>
  );
};

export default RoleDetailsPage;
