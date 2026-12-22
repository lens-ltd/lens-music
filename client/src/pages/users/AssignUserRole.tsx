import Button from "@/components/inputs/Button";
import Combobox from "@/components/inputs/Combobox";
import Modal from "@/components/modals/Modal";
import { useFetchRoles } from "@/hooks/roles/roles.hooks";
import { useAssignUserRole } from "@/hooks/users/userMutations.hooks";
import {
  setAssignUserRoleModal,
  setSelectedUser,
} from "@/state/features/userSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useI18n } from "@/i18n/i18n";
import { capitalizeString } from "@/utils/strings.helper";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const AssignUserRole = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { assignUserRoleModal, selectedUser } = useAppSelector(
    (state) => state.user,
  );
  const { rolesList } = useAppSelector((state) => state.role);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");

  const { fetchRoles, isFetching: rolesLoading } = useFetchRoles();
  const { assignUserRole, isLoading, data, isSuccess, isError, error, reset } =
    useAssignUserRole();

  const closeModal = useCallback(() => {
    dispatch(setAssignUserRoleModal(false));
    dispatch(setSelectedUser(undefined));
    setSelectedRoleId("");
  }, [dispatch]);

  useEffect(() => {
    if (assignUserRoleModal) {
      fetchRoles({ page: 0, size: 100 });
    }
  }, [assignUserRoleModal, fetchRoles]);

  // Best-effort preselect: users only carry roleName, so match by name.
  useEffect(() => {
    if (assignUserRoleModal && selectedUser?.roleName) {
      const currentRole = rolesList.find(
        (role) => role.name === selectedUser.roleName,
      );
      if (currentRole) {
        setSelectedRoleId(currentRole.id);
      }
    }
  }, [assignUserRoleModal, selectedUser?.roleName, rolesList]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t("pages.users.assign.success"));
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal, t]);

  useEffect(() => {
    if (isError) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.users.assign.error");
      toast.error(message);
      reset();
    }
  }, [isError, error, reset, t]);

  const roleOptions = useMemo(
    () =>
      (rolesList || []).map((role) => ({
        value: role.id,
        label: capitalizeString(role.name),
      })),
    [rolesList],
  );

  return (
    <Modal
      isOpen={assignUserRoleModal}
      onClose={closeModal}
      heading={t("action.assignRole")}
    >
      <article className="w-full flex flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t("pages.users.assign.body", {
            name:
              selectedUser?.name ||
              selectedUser?.email ||
              t("pages.users.assign.thisUser"),
          })}
        </p>
        <Combobox
          label={t("pages.users.role")}
          required
          placeholder={t("pages.users.assign.placeholder")}
          options={roleOptions}
          value={selectedRoleId}
          onChange={setSelectedRoleId}
          isLoading={rolesLoading}
        />
        <div className="flex justify-end gap-3">
          <Button type="button" onClick={closeModal}>
            {t("pages.users.cancel")}
          </Button>
          <Button
            primary
            submit
            isLoading={isLoading}
            disabled={!selectedRoleId || !selectedUser?.id}
            onClick={(e) => {
              e.preventDefault();
              if (!selectedUser?.id || !selectedRoleId) return;
              assignUserRole({ id: selectedUser.id, roleId: selectedRoleId });
            }}
          >
            {t("action.assignRole")}
          </Button>
        </div>
      </article>
    </Modal>
  );
};

export default AssignUserRole;
