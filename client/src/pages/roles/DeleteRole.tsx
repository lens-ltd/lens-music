import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useDeleteRole } from "@/hooks/roles/roleMutations.hooks";
import { setDeleteRoleModal, setSelectedRole } from "@/state/features/roleSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useI18n } from "@/i18n/i18n";
import { capitalizeString } from "@/utils/strings.helper";
import { useCallback } from "react";

interface DeleteRoleProps {
  onDeleted?: () => void;
}

const DeleteRole = ({ onDeleted }: DeleteRoleProps) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { deleteRoleModal, selectedRole } = useAppSelector(
    (state) => state.role,
  );
  const { deleteRole, isDeleting } = useDeleteRole();

  const closeModal = useCallback(() => {
    dispatch(setDeleteRoleModal(false));
    dispatch(setSelectedRole(undefined));
  }, [dispatch]);

  const handleDelete = async () => {
    if (!selectedRole?.id) {
      return;
    }

    const success = await deleteRole(selectedRole.id);
    if (success) {
      onDeleted?.();
      closeModal();
    }
  };

  const holders = selectedRole?.userCount ?? 0;
  const name = selectedRole?.name
    ? capitalizeString(selectedRole.name)
    : t("pages.roles.delete.thisRole");

  return (
    <Modal
      isOpen={deleteRoleModal}
      onClose={closeModal}
      headingClassName="text-(--danger)"
      heading={t("pages.roles.delete.heading", { name })}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body leading-6 text-(--muted)">
          {holders > 0
            ? t(
                holders === 1
                  ? "pages.roles.delete.bodyHeldOne"
                  : "pages.roles.delete.bodyHeld",
                { name, count: holders },
              )
            : t("pages.roles.delete.body", { name })}
        </p>
        <ActionRow>
          <Button type="button" onClick={closeModal}>
            {t("pages.roles.cancel")}
          </Button>
          <Button
            danger
            type="button"
            onClick={(event) => {
              event.preventDefault();
              void handleDelete();
            }}
            isLoading={isDeleting}
            disabled={isDeleting}
          >
            {t("pages.roles.delete.confirm")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default DeleteRole;
