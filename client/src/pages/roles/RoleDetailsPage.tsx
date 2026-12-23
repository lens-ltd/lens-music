import Button from "@/components/inputs/Button";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import Loader from "@/components/inputs/Loader";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import { PERMISSIONS } from "@/constants/permission.constants";
import UserLayout from "@/containers/UserLayout";
import { useCan } from "@/hooks/auth/useCan";
import { useFetchRoleById } from "@/hooks/roles/roles.hooks";
import { useI18n } from "@/i18n/i18n";
import DeleteRole from "@/pages/roles/DeleteRole";
import PermissionGroups from "@/pages/roles/PermissionGroups";
import { useFetchPermissionAreasQuery } from "@/state/api/apiQuerySlice";
import { setDeleteRoleModal, setSelectedRole } from "@/state/features/roleSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect } from "react";

const RoleDetailsPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const can = useCan();
  const { fetchRoleById, isFetching, isError } = useFetchRoleById();
  const stored = useAppSelector((state) => state.role.role);
  const role = stored?.id === id ? stored : undefined;
  const { data: areas } = useFetchPermissionAreasQuery();

  useEffect(() => {
    if (id) {
      fetchRoleById({ id });
    }
  }, [id, fetchRoleById]);

  const rolesCrumb = { label: t("nav.roles"), to: "/roles" };

  if (isFetching || (!role && !isError)) {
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

  const displayName = capitalizeString(role.name);
  const canManage = can(PERMISSIONS.MANAGE_ROLE);
  const canSeeUsers = can(PERMISSIONS.READ_USER);
  const holders = role.users ?? [];

  return (
    <UserLayout breadcrumb={[rolesCrumb, { label: displayName }]}>
      <PageHeader
        title={displayName}
        description={role.description || t("pages.roles.detailsDescription")}
        action={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              {!role.isSystem && (
                <Button
                  danger
                  onClick={(event) => {
                    event.preventDefault();
                    dispatch(setSelectedRole({ ...role, userCount: holders.length }));
                    dispatch(setDeleteRoleModal(true));
                  }}
                >
                  {t("pages.roles.delete.confirm")}
                </Button>
              )}
              <Button primary route={`/roles/${id}/edit`}>
                {t("pages.roles.edit")}
              </Button>
            </div>
          ) : undefined
        }
      />
      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard variant="open" title={t("pages.roles.section.details")}>
          <KeyValueList>
            <KeyValuePair
              keyText="type"
              label={t("pages.roles.field.type")}
              valueText={t(role.isSystem ? "pages.roles.type.system" : "pages.roles.type.custom")}
            />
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
          {role.isSystem && (
            <p className="mt-3 type-meta">{t("pages.roles.type.systemHint")}</p>
          )}
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.roles.section.permissions")}
          description={
            role.permissions.length > 0
              ? t(
                  role.permissions.length === 1
                    ? "pages.roles.permissions.countOne"
                    : "pages.roles.permissions.count",
                  { count: role.permissions.length },
                )
              : undefined
          }
        >
          <PermissionGroups areas={areas?.data ?? []} granted={role.permissions} />
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.roles.section.users")}
          description={t(
            holders.length === 1 ? "pages.roles.users.countOne" : "pages.roles.users.count",
            { count: holders.length },
          )}
        >
          {holders.length === 0 ? (
            <p className="type-body text-(--muted)">{t("pages.roles.users.none")}</p>
          ) : (
            <ul className="flex flex-col">
              {holders.map((holder) => (
                <li
                  key={holder.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-(--line) py-2.5 first:pt-0 last:border-b-0 last:pb-0"
                >
                  <span className="flex min-w-0 flex-col">
                    {canSeeUsers ? (
                      <Link
                        to={`/users/${holder.id}`}
                        className="type-body text-(--ink) underline-offset-2 hover:underline"
                      >
                        {holder.name}
                      </Link>
                    ) : (
                      <span className="type-body text-(--ink)">{holder.name}</span>
                    )}
                    <span className="type-meta break-all">{holder.email}</span>
                  </span>
                  {holder.status !== "ACTIVE" && <StatusBadge status={holder.status} />}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
      <DeleteRole onDeleted={() => navigate("/roles")} />
    </UserLayout>
  );
};

export default RoleDetailsPage;
