import { ActionRow } from "@/components/layout/PageFooter";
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
import PermissionGroups from "@/pages/roles/PermissionGroups";
import UserRolesModal from "@/pages/users/UserRolesModal";
import Modal from "@/components/modals/Modal";
import { useCan } from "@/hooks/auth/useCan";
import { useResetUserMfa, useSetUserStatus } from "@/hooks/users/userMutations.hooks";
import { useFetchPermissionAreasQuery } from "@/state/api/apiQuerySlice";
import {
  setAssignUserRoleModal,
  setSelectedUser,
} from "@/state/features/userSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { User } from "@/types/models/user.types";
import { formatPhone } from "@/utils/phone.helper";
import { capitalizeString, formatDate } from "@/utils/strings.helper";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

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
  const { user: storeUser } = useAppSelector((state) => state.user);
  const { user: authUser } = useAppSelector((state) => state.auth);
  const can = useCan();
  const isSelf = authUser?.id === id;
  // Nobody changes their own roles or status; the API refuses it too.
  const canAssignRole = can(PERMISSIONS.ASSIGN_ROLE) && !isSelf && !fetchedUser?.isDeleted;
  const canSetStatus = can(PERMISSIONS.UPDATE_USER) && !isSelf && !fetchedUser?.isDeleted;
  const canSeeRoles = can(PERMISSIONS.READ_ROLE);
  const { data: areas } = useFetchPermissionAreasQuery();
  const { setUserStatus, isLoading: isSavingStatus } = useSetUserStatus();
  const { resetUserMfa, isLoading: isResettingMfa } = useResetUserMfa();
  const [confirmMfaReset, setConfirmMfaReset] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    if (id) {
      void fetchUserById({ id });
    }
  }, [fetchUserById, id]);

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
  const roles = user.roles ?? [];
  const isActive = user.status === "ACTIVE";
  const reload = () => {
    if (id) void fetchUserById({ id });
  };
  const changeStatus = async (status: "ACTIVE" | "INACTIVE") => {
    if (await setUserStatus(user.id, status)) {
      setConfirmDeactivate(false);
      reload();
    }
  };

  return (
    <UserLayout breadcrumb={[usersCrumb, { label: displayName }]}>
      <PageHeader
        title={displayName}
        meta={<StatusBadge status={user.status} />}
        description={t(user.isDeleted ? "pages.users.deleted" : "pages.users.detailsDescription")}
        action={
          (canAssignRole || canSetStatus) && (
            <div className="flex flex-wrap gap-2">
              {canSetStatus && (
                <Button
                  danger={isActive}
                  isLoading={!isActive && isSavingStatus}
                  onClick={(e) => {
                    e.preventDefault();
                    if (isActive) setConfirmDeactivate(true);
                    else void changeStatus("ACTIVE");
                  }}
                >
                  {t(isActive ? "pages.users.status.deactivate" : "pages.users.status.reactivate")}
                </Button>
              )}
              {canAssignRole && (
                <Button
                  primary
                  onClick={(e) => {
                    e.preventDefault();
                    dispatch(setSelectedUser(user));
                    dispatch(setAssignUserRoleModal(true));
                  }}
                >
                  {t("pages.users.roles.change")}
                </Button>
              )}
            </div>
          )
        }
      />
      <div className="flex w-full flex-col gap-8">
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
          title={t("twoStep.title")}
          description={t(user.usesTwoSteps ? "pages.users.twoStep.on" : "pages.users.twoStep.off")}
          bodyClassName="hidden"
          action={
            canSetStatus &&
            user.usesTwoSteps && (
              <Button onClick={() => setConfirmMfaReset(true)}>{t("pages.users.twoStep.reset")}</Button>
            )
          }
        >
          {null}
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.users.section.access")}
          description={t("pages.users.section.accessDescription")}
        >
          {roles.length === 0 ? (
            <p className="type-body text-(--muted)">{t("pages.users.noRole")}</p>
          ) : (
            <ul className="flex flex-col">
              {roles.map((role) => (
                <li
                  key={role.id}
                  className="flex flex-col border-b border-(--line) py-2.5 first:pt-0 last:border-b-0 last:pb-0"
                >
                  {canSeeRoles ? (
                    <Link
                      to={`/roles/${role.id}`}
                      className="type-body text-(--ink) underline-offset-2 hover:underline"
                    >
                      {capitalizeString(role.name)}
                    </Link>
                  ) : (
                    <span className="type-body text-(--ink)">{capitalizeString(role.name)}</span>
                  )}
                  {role.description && <span className="type-meta">{role.description}</span>}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.users.section.permissions")}
          description={
            permissionCount
              ? t(
                  permissionCount === 1
                    ? "pages.users.permissions.countOne"
                    : "pages.users.permissions.count",
                  { count: permissionCount },
                )
              : undefined
          }
        >
          <PermissionGroups
            areas={areas?.data ?? []}
            granted={user.permissions ?? []}
            sources={user.permissionSources}
          />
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
      <UserRolesModal onSaved={reload} />
      <Modal
        isOpen={confirmMfaReset}
        onClose={() => setConfirmMfaReset(false)}
        heading={t("pages.users.twoStep.reset")}
      >
        <article className="flex w-full flex-col gap-4">
          <p className="type-body leading-6 text-(--muted)">
            {t("pages.users.twoStep.confirmBody", { name: displayName })}
          </p>
          <ActionRow>
            <Button onClick={() => setConfirmMfaReset(false)}>{t("pages.users.cancel")}</Button>
            <Button
              danger
              isLoading={isResettingMfa}
              onClick={async () => {
                if (await resetUserMfa(user.id)) reload();
                setConfirmMfaReset(false);
              }}
            >
              {t("pages.users.twoStep.reset")}
            </Button>
          </ActionRow>
        </article>
      </Modal>
      <Modal
        isOpen={confirmDeactivate}
        onClose={() => setConfirmDeactivate(false)}
        headingClassName="text-(--danger)"
        heading={t("pages.users.status.confirmHeading", { name: displayName })}
      >
        <article className="flex w-full flex-col gap-4">
          <p className="type-body leading-6 text-(--muted)">
            {t("pages.users.status.confirmBody")}
          </p>
          <ActionRow>
            <Button type="button" onClick={() => setConfirmDeactivate(false)}>
              {t("pages.users.cancel")}
            </Button>
            <Button
              danger
              isLoading={isSavingStatus}
              disabled={isSavingStatus}
              onClick={(e) => {
                e.preventDefault();
                void changeStatus("INACTIVE");
              }}
            >
              {t("pages.users.status.deactivate")}
            </Button>
          </ActionRow>
        </article>
      </Modal>
    </UserLayout>
  );
};

export default UserDetailsPage;
