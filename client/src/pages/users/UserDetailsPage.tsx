import Button from "@/components/inputs/Button";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import Loader from "@/components/inputs/Loader";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import UserLayout from "@/containers/UserLayout";
import { PERMISSIONS } from "@/constants/permission.constants";
import { useFetchUserById } from "@/hooks/users/users.hooks";
import { useI18n } from "@/i18n/i18n";
import AssignUserRole from "@/pages/users/AssignUserRole";
import {
  setAssignUserRoleModal,
  setSelectedUser,
} from "@/state/features/userSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { User } from "@/types/models/user.types";
import { formatPhone } from "@/utils/phone.helper";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";

const DATE_FORMAT = "D MMM YYYY, HH:mm";

const UserDetailsPage = () => {
  const { t } = useI18n();

  // NAVIGATION
  const { id } = useParams<{ id: string }>();

  // FETCH USER BY ID
  const {
    fetchUserById,
    isFetching,
    isError,
    error,
    isSuccess,
    isUninitialized,
    data: fetchedUser,
  } = useFetchUserById();
  const dispatch = useAppDispatch();
  const { user: storeUser, assignUserRoleModal } = useAppSelector(
    (state) => state.user,
  );
  const { user: authUser } = useAppSelector((state) => state.auth);
  const canAssignRole = authUser?.permissions?.includes(
    PERMISSIONS.UPDATE_USER,
  );

  useEffect(() => {
    if (id && !assignUserRoleModal) {
      void fetchUserById({ id });
    }
  }, [fetchUserById, id, assignUserRoleModal]);

  const user: User | undefined = useMemo(() => {
    if (fetchedUser && fetchedUser.id === id) {
      return fetchedUser as User;
    }
    if (storeUser && storeUser.id === id) {
      return storeUser;
    }
    return undefined;
  }, [fetchedUser, storeUser, id]);

  const usersCrumb = { label: t("nav.users"), to: "/users" };

  if (isUninitialized || isFetching) {
    return (
      <UserLayout breadcrumb={[usersCrumb]}>
        <div className="flex min-h-[50vh] w-full items-center justify-center">
          <Loader className="text-(--signal)" />
        </div>
      </UserLayout>
    );
  }

  if (isError || !user || (isSuccess && user.id !== id)) {
    const message = isError
      ? (error as { data?: { message?: string } })?.data?.message ||
        t("pages.users.loadError")
      : t("pages.users.notFoundBody");
    return (
      <UserLayout breadcrumb={[usersCrumb]}>
        <PageHeader
          title={t("pages.users.notFound")}
          description={message}
          action={<Button route="/users">{t("pages.users.backToList")}</Button>}
        />
      </UserLayout>
    );
  }

  const displayName = user.name || user.email || t("pages.users.unnamed");
  const permissionCount = user.permissions?.length ?? 0;

  return (
    <UserLayout breadcrumb={[usersCrumb, { label: displayName }]}>
      <PageHeader
        title={displayName}
        meta={<StatusBadge status={user.status} />}
        description={t("pages.users.detailsDescription")}
        action={
          canAssignRole && (
            <Button
              primary
              onClick={(e) => {
                e.preventDefault();
                dispatch(setSelectedUser(user));
                dispatch(setAssignUserRoleModal(true));
              }}
            >
              {user.roleName
                ? t("pages.users.changeRole")
                : t("action.assignRole")}
            </Button>
          )
        }
      />
      <div className="flex w-full max-w-[720px] flex-col gap-8">
        <SectionCard
          variant="open"
          title={t("pages.users.section.profile")}
          description={t("pages.users.section.profileDescription")}
        >
          {user.avatarUrl && (
            <img
              src={user.avatarUrl}
              alt=""
              className="mb-4 size-12 rounded-full object-cover"
            />
          )}
          <KeyValueList>
            <KeyValuePair
              keyText="name"
              label={t("pages.users.field.name")}
              valueText={user.name}
            />
            <KeyValuePair
              keyText="email"
              label={t("pages.users.field.email")}
              valueText={user.email}
            />
            <KeyValuePair
              keyText="phoneNumber"
              label={t("pages.users.field.phone")}
              valueText={formatPhone(user.phoneNumber)}
            />
            <KeyValuePair
              keyText="country"
              label={t("pages.users.field.country")}
              valueText={user.country}
            />
          </KeyValueList>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.users.section.access")}
          description={t("pages.users.section.accessDescription")}
        >
          <KeyValueList>
            <KeyValuePair
              keyText="role"
              label={t("pages.users.role")}
              valueText={capitalizeString(user.roleName)}
              emptyText={t("pages.users.noRole")}
            />
            <KeyValuePair
              keyText="permissions"
              label={t("pages.users.field.permissions")}
              valueText={
                permissionCount
                  ? t(
                      permissionCount === 1
                        ? "table.permission"
                        : "table.permissionPlural",
                      { count: permissionCount },
                    )
                  : undefined
              }
            />
          </KeyValueList>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.users.section.workspace")}
          description={t("pages.users.section.workspaceDescription")}
        >
          <KeyValueList>
            <KeyValuePair
              keyText="labels"
              label={t("pages.users.field.labels")}
              valueText={user.labels?.length || 0}
            />
            <KeyValuePair
              keyText="releases"
              label={t("pages.users.field.releases")}
              valueText={user.releases?.length || 0}
            />
            <KeyValuePair
              keyText="created"
              label={t("pages.users.field.created")}
              valueText={
                user.createdAt
                  ? formatDate(user.createdAt, DATE_FORMAT)
                  : undefined
              }
            />
            <KeyValuePair
              keyText="lastUpdated"
              label={t("pages.users.field.updated")}
              valueText={
                user.updatedAt
                  ? formatDate(user.updatedAt, DATE_FORMAT)
                  : undefined
              }
            />
          </KeyValueList>
        </SectionCard>
      </div>
      <AssignUserRole />
    </UserLayout>
  );
};

export default UserDetailsPage;
