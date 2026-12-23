import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Loader from "@/components/inputs/Loader";
import Modal from "@/components/modals/Modal";
import { Checkbox } from "@/components/ui/checkbox";
import { useFetchRoles } from "@/hooks/roles/roles.hooks";
import { useSetUserRoles } from "@/hooks/users/userMutations.hooks";
import {
  setAssignUserRoleModal,
  setSelectedUser,
} from "@/state/features/userSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useI18n } from "@/i18n/i18n";
import { capitalizeString } from "@/utils/strings.helper";
import { useCallback, useEffect, useId, useMemo, useState } from "react";

interface UserRolesModalProps {
  onSaved?: () => void;
}

/**
 * Chooses the roles a user holds: any number of them. A role that grants a
 * permission the person choosing does not hold cannot be given or taken away;
 * the API applies the same rule.
 */
const UserRolesModal = ({ onSaved }: UserRolesModalProps) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const baseId = useId();
  const { assignUserRoleModal, selectedUser } = useAppSelector(
    (state) => state.user,
  );
  const { rolesList } = useAppSelector((state) => state.role);
  const ownPermissions = useAppSelector((state) => state.auth.user?.permissions);
  const [selected, setSelected] = useState<string[]>([]);

  const { fetchRoles, isFetching: rolesLoading } = useFetchRoles();
  const { setUserRoles, isLoading } = useSetUserRoles();

  const closeModal = useCallback(() => {
    dispatch(setAssignUserRoleModal(false));
    dispatch(setSelectedUser(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (assignUserRoleModal) {
      fetchRoles({ page: 0, size: 100 });
    }
  }, [assignUserRoleModal, fetchRoles]);

  const current = useMemo(
    () => (selectedUser?.roles ?? []).map((role) => role.id),
    [selectedUser?.roles],
  );

  useEffect(() => {
    if (assignUserRoleModal) setSelected(current);
  }, [assignUserRoleModal, current]);

  const own = useMemo(() => new Set(ownPermissions ?? []), [ownPermissions]);
  const changed =
    selected.length !== current.length || selected.some((id) => !current.includes(id));

  const toggle = (roleId: string, checked: boolean) =>
    setSelected((ids) => (checked ? [...ids, roleId] : ids.filter((id) => id !== roleId)));

  const save = async () => {
    if (!selectedUser?.id) return;
    if (await setUserRoles(selectedUser.id, selected)) {
      onSaved?.();
      closeModal();
    }
  };

  return (
    <Modal
      isOpen={assignUserRoleModal}
      onClose={closeModal}
      heading={t("pages.users.roles.heading")}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t("pages.users.roles.body", {
            name:
              selectedUser?.name ||
              selectedUser?.email ||
              t("pages.users.assign.thisUser"),
          })}
        </p>
        {rolesLoading && rolesList.length === 0 ? (
          <div className="flex justify-center py-6">
            <Loader className="text-(--signal)" />
          </div>
        ) : (
          <ul className="flex max-h-[50vh] flex-col overflow-y-auto">
            {rolesList.map((role) => {
              const mine = (role.permissions ?? []).every((name) => own.has(name));
              const inputId = `${baseId}-${role.id}`;
              return (
                <li
                  key={role.id}
                  className="flex items-start gap-3 border-b border-(--line) py-2.5 last:border-b-0"
                >
                  <Checkbox
                    id={inputId}
                    className="mt-0.5"
                    checked={selected.includes(role.id)}
                    disabled={!mine}
                    onCheckedChange={(checked) => toggle(role.id, checked === true)}
                  />
                  <label htmlFor={inputId} className="flex min-w-0 flex-col">
                    <span className={`type-body ${mine ? "text-(--ink)" : "text-(--muted)"}`}>
                      {capitalizeString(role.name)}
                    </span>
                    <span className="type-meta">
                      {mine ? role.description : t("pages.users.roles.notYours")}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {selected.length === 0 && (
          <p className="type-meta">{t("pages.users.roles.noneWarning")}</p>
        )}
        <ActionRow>
          <Button type="button" onClick={closeModal}>
            {t("pages.users.cancel")}
          </Button>
          <Button
            primary
            isLoading={isLoading}
            disabled={!changed || !selectedUser?.id || isLoading}
            onClick={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {t("pages.users.roles.save")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default UserRolesModal;
