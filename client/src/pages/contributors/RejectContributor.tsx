import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useRejectContributor } from "@/hooks/contributors/contributor.hooks";
import {
  setRejectContributorModal,
  setSelectedContributor,
} from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";
import TextArea from "@/components/inputs/TextArea";

const RejectContributor = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { rejectContributorModal, selectedContributor } = useAppSelector(
    (state) => state.contributor,
  );

  const [notes, setNotes] = useState("");

  const { rejectContributor, isLoading, data, isSuccess, reset } =
    useRejectContributor();

  const closeModal = useCallback(() => {
    dispatch(setRejectContributorModal(false));
    dispatch(setSelectedContributor(undefined));
    setNotes("");
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t("pages.contributors.reject.done"));
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal, t]);

  return (
    <Modal
      isOpen={rejectContributorModal}
      onClose={closeModal}
      heading={t("pages.contributors.reject.title")}
    >
      <article className="flex w-full flex-col gap-5">
        <p className="type-body text-(--ink)">
          {t("pages.contributors.reject.body", {
            name:
              getContributorName(selectedContributor) ||
              t("pages.contributors.thisContributor"),
          })}
        </p>
        <TextArea
          label={t("pages.contributors.reject.note")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder={t("pages.contributors.reject.notePlaceholder")}
        />
        <footer className="flex flex-wrap justify-end gap-2">
          <Button onClick={closeModal} disabled={isLoading}>
            {t("pages.contributors.cancel")}
          </Button>
          <Button
            danger
            isLoading={isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (selectedContributor?.id) {
                rejectContributor({
                  id: selectedContributor.id,
                  notes: notes.trim() || undefined,
                });
              }
            }}
          >
            {t("pages.contributors.reject.title")}
          </Button>
        </footer>
      </article>
    </Modal>
  );
};

export default RejectContributor;
