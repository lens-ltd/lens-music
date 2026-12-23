import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import {
  useFetchContributorManagers,
  useUnassignContributorManager,
} from "@/hooks/contributors/contributor.hooks";
import {
  setSelectedManager,
  setUnassignManagerModal,
} from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";

const UnassignContributorManager = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { unassignManagerModal, selectedManager, contributor } = useAppSelector(
    (state) => state.contributor,
  );
  const { fetchManagers } = useFetchContributorManagers();
  const {
    unassignManager,
    isLoading,
    data,
    isSuccess,
    isError,
    error,
    reset,
  } = useUnassignContributorManager();

  const closeModal = useCallback(() => {
    dispatch(setUnassignManagerModal(false));
    dispatch(setSelectedManager(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t("pages.contributors.unassign.done"));
      if (contributor?.id) {
        fetchManagers({ id: contributor.id });
      }
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal, contributor?.id, fetchManagers, t]);

  useEffect(() => {
    if (isError) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.contributors.unassign.error");
      toast.error(message);
      reset();
    }
  }, [isError, error, reset, t]);

  const managerLabel =
    selectedManager?.user?.name ||
    selectedManager?.user?.email ||
    t("pages.contributors.thisUser");

  return (
    <Modal
      isOpen={unassignManagerModal}
      onClose={closeModal}
      heading={t("pages.contributors.unassign.title")}
    >
      <article className="flex w-full flex-col gap-5">
        <p className="type-body text-(--ink)">
          {t("pages.contributors.unassign.body", {
            manager: managerLabel,
            name:
              getContributorName(contributor) ||
              t("pages.contributors.thisContributor"),
          })}
        </p>
        <ActionRow>
          <Button onClick={closeModal} disabled={isLoading}>
            {t("pages.contributors.cancel")}
          </Button>
          <Button
            danger
            isLoading={isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (contributor?.id && selectedManager?.userId) {
                unassignManager({
                  id: contributor.id,
                  userId: selectedManager.userId,
                });
              }
            }}
          >
            {t("pages.contributors.unassign.title")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default UnassignContributorManager;
