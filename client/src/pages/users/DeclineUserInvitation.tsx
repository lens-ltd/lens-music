import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import {
  setDeclineInvitationModal,
  setSelectedUserInvitation,
} from "@/state/features/userInvitationSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useI18n } from "@/i18n/i18n";
import { useCallback } from "react";

interface DeclineUserInvitationProps {
  isDeclining: boolean;
  onConfirm: (id: string) => Promise<boolean | void> | boolean | void;
}

const DeclineUserInvitation = ({
  isDeclining,
  onConfirm,
}: DeclineUserInvitationProps) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { declineInvitationModal, selectedUserInvitation } = useAppSelector(
    (state) => state.userInvitation,
  );

  const closeModal = useCallback(() => {
    dispatch(setDeclineInvitationModal(false));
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
      isOpen={declineInvitationModal}
      onClose={closeModal}
      headingClassName="text-(--danger)"
      heading={t("pages.invitations.decline.heading")}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t("pages.invitations.decline.body", {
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
            isLoading={isDeclining}
            disabled={isDeclining}
          >
            {t("pages.invitations.decline.confirm")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default DeclineUserInvitation;
