import { useI18n } from '@/i18n/i18n';
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useSubmitRelease } from "@/hooks/releases/release.hooks";
import {
  setSelectedRelease,
  setSubmitReleaseModal,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const getMutationErrorMessage = (error: unknown) => {
  if (typeof error !== "object" || !error) return "Failed to submit release.";

  const errorWithData = error as {
    data?: { message?: string } | string;
    error?: string;
  };

  if (typeof errorWithData.data === "string") return errorWithData.data;
  if (typeof errorWithData.data?.message === "string") {
    return errorWithData.data.message;
  }
  if (typeof errorWithData.error === "string") return errorWithData.error;

  return "Failed to submit release.";
};

const SubmitRelease = () => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { release, selectedRelease, submitReleaseModal } = useAppSelector(
    (state) => state.release,
  );
  const activeRelease = selectedRelease ?? release;
  const { submitRelease, isLoading, data, isSuccess, isError, error, reset } =
    useSubmitRelease();

  const closeModal = useCallback(() => {
    dispatch(setSubmitReleaseModal(false));
    dispatch(setSelectedRelease(undefined));
    reset();
  }, [dispatch, reset]);

  useEffect(() => {
    if (isSuccess) {
      if (data?.data?.valid) {
        toast.success(data?.message || "Release submitted for review.");
        closeModal();
        navigate("/releases");
        return;
      }

      const issueCount = data?.data?.errors?.length ?? 0;
      toast.error(
        issueCount > 0
          ? `Submission failed. ${issueCount} validation issue${issueCount === 1 ? "" : "s"} found.`
          : "Submission failed.",
      );
    }
  }, [isSuccess, data, closeModal, navigate]);

  useEffect(() => {
    if (isError && error) {
      toast.error(getMutationErrorMessage(error));
    }
  }, [isError, error]);

  return (
    <Modal
      isOpen={submitReleaseModal}
      onClose={closeModal}
      heading={t('pages.releases.submit.heading', { title: activeRelease?.title ?? '' })}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t('pages.releases.submit.body')}
        </p>
        <footer className="flex justify-end gap-2">
          <Button
            onClick={(event) => {
              event.preventDefault();
              closeModal();
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            primary
            isLoading={isLoading}
            onClick={(event) => {
              event.preventDefault();
              if (activeRelease?.id) {
                submitRelease({ id: activeRelease.id });
              }
            }}
          >
            {t('pages.releases.submit.confirm')}
          </Button>
        </footer>
      </article>
    </Modal>
  );
};

export default SubmitRelease;
