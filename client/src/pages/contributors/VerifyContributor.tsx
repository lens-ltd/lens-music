import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useVerifyContributor } from "@/hooks/contributors/contributor.hooks";
import {
  setSelectedContributor,
  setVerifyContributorModal,
} from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";

const VerifyContributor = () => {
  // STATE
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { verifyContributorModal, selectedContributor } = useAppSelector(
    (state) => state.contributor,
  );

  // VERIFY CONTRIBUTOR
  const { verifyContributor, isLoading, data, isSuccess, reset } =
    useVerifyContributor();

  // CLOSE MODAL
  const closeModal = useCallback(() => {
    dispatch(setVerifyContributorModal(false));
    dispatch(setSelectedContributor(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      if (data?.message) {
        toast.success(data?.message);
      }
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal]);

  return (
    <Modal
      isOpen={verifyContributorModal}
      onClose={closeModal}
      heading={t("pages.contributors.verify.title")}
    >
      <article className="flex w-full flex-col gap-5">
        <p className="type-body text-(--ink)">
          {t("pages.contributors.verify.body", {
            name:
              getContributorName(selectedContributor) ||
              t("pages.contributors.thisContributor"),
          })}
        </p>
        <footer className="flex flex-wrap justify-end gap-2">
          <Button onClick={closeModal} disabled={isLoading}>
            {t("pages.contributors.cancel")}
          </Button>
          <Button
            primary
            submit
            isLoading={isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (selectedContributor?.id) {
                verifyContributor({ id: selectedContributor?.id });
              }
            }}
          >
            {t("pages.contributors.action.verify")}
          </Button>
        </footer>
      </article>
    </Modal>
  );
};

export default VerifyContributor;
