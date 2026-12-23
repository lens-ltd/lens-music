import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useDeleteContributorMembership } from "@/hooks/contributors/contributorMembership.hooks";
import {
  setDeleteContributorMembershipModal,
  setSelectedContributorMembership,
} from "@/state/features/contributorMembershipSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";

const DeleteContributorMembership = () => {
  // STATE
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { contributor } = useAppSelector((state) => state.contributor);
  const { deleteContributorMembershipModal, selectedContributorMembership } =
    useAppSelector((state) => state.contributorMembership);

  // DELETE CONTRIBUTOR MEMBERSHIP
  const { deleteContributorMembership, isLoading, isSuccess, reset } =
    useDeleteContributorMembership();

  // CLOSE MODAL
  const closeModal = useCallback(() => {
    dispatch(setDeleteContributorMembershipModal(false));
    dispatch(setSelectedContributorMembership(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      if (selectedContributorMembership?.id) {
        toast.success(
          t("pages.contributors.removeMember.done", {
            member:
              getContributorName(
                selectedContributorMembership?.memberContributor,
              ) || t("pages.contributors.thisContributor"),
          }),
        );
      }
      reset();
      closeModal();
    }
  }, [isSuccess, selectedContributorMembership, reset, closeModal, t]);

  const member =
    getContributorName(selectedContributorMembership?.memberContributor) ||
    t("pages.contributors.thisContributor");
  const group =
    getContributorName(selectedContributorMembership?.parentContributor) ||
    (contributor?.id === selectedContributorMembership?.parentContributorId
      ? getContributorName(contributor)
      : "") ||
    t("pages.contributors.thisGroup");

  return (
    <Modal
      isOpen={deleteContributorMembershipModal}
      onClose={closeModal}
      heading={t("pages.contributors.removeMember.title")}
    >
      <article className="flex w-full flex-col gap-5">
        <p className="type-body text-(--ink)">
          {t("pages.contributors.removeMember.body", { member, group })}
        </p>
        <ActionRow>
          <Button onClick={closeModal} disabled={isLoading}>
            {t("pages.contributors.cancel")}
          </Button>
          <Button
            danger
            onClick={(e) => {
              e.preventDefault();
              if (selectedContributorMembership?.id) {
                deleteContributorMembership({
                  id: selectedContributorMembership?.id,
                });
              }
            }}
            isLoading={isLoading}
          >
            {t("pages.contributors.removeMember.title")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default DeleteContributorMembership;
