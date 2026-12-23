import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import {
  setRevokeInvitationModal,
  setSelectedUserInvitation,
} from "@/state/features/userInvitationSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useI18n } from "@/i18n/i18n";
import { useCallback } from "react";

interface RevokeUserInvitationProps {
  isRevoking: boolean;
  onConfirm: (id: string) => Promise<boolean | void> | boolean | void;
}

const RevokeUserInvitation = ({
  isRevoking,
  onConfirm,
}: RevokeUserInvitationProps) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { revokeInvitationModal, selectedUserInvitation } = useAppSelector(
    (state) => state.userInvitation,
  );

  const closeModal = useCallback(() => {
    dispatch(setRevokeInvitationModal(false));
    dispatch(setSelectedUserInvitation(undefined));
  }, [dispatch]);

  const handleConfirm = async () => {
    if (!selectedUserInvitation?.id) {
      return;
    }

    const success = await onConfirm(selectedUserInvitation.id);
    if (success !== false) {
      closeModal();
    }
  };

  return (
    <Modal
      isOpen={revokeInvitationModal}
      onClose={closeModal}
      headingClassName="text-(--danger)"
      heading={t("pages.invitations.revoke.heading")}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t("pages.invitations.revoke.body", {
            email:
              selectedUserInvitation?.email ||
              t("pages.invitations.thisPerson"),
          })}
        </p>
        <ActionRow>
          <Button type="button" onClick={closeModal}>
            {t("pages.invitations.cancel")}
          </Button>
          <Button
            danger
            type="button"
            onClick={(event) => {
              event.preventDefault();
              void handleConfirm();
            }}
            isLoading={isRevoking}
            disabled={isRevoking}
          >
            {t("pages.invitations.revoke.confirm")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default RevokeUserInvitation;
