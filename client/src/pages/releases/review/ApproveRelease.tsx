import { useNavigate } from 'react-router-dom';
import { ActionRow } from "@/components/layout/PageFooter";
import { useI18n } from "@/i18n/i18n";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useApproveRelease } from "@/hooks/releases/release-review.hooks";
import {
  setApproveReleaseModal,
  setSelectedRelease,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { apiErrorMessage } from "@/utils/api-error";

/** Confirms an approval once the reviewer has gone through the checklist. */
const ApproveRelease = ({ checklist }: { checklist: string[] }) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { approveReleaseModal, selectedRelease } = useAppSelector(
    (state) => state.release,
  );

  const { approveRelease, isLoading, data, isSuccess, error, reset } =
    useApproveRelease();

  const navigate = useNavigate();
  const closeModal = useCallback(() => {
    dispatch(setApproveReleaseModal(false));
    dispatch(setSelectedRelease(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t('pages.review.approve.done'));
      reset();
      closeModal();
      // The change is part of the release now, and has no page of its own.
      if (selectedRelease?.revisionOfId) navigate(`/releases/${selectedRelease.revisionOfId}`);
    }
  }, [isSuccess, data, reset, closeModal, navigate, selectedRelease, t]);

  useEffect(() => {
    if (error) {
      toast.error(apiErrorMessage(error, t('pages.review.approve.failed')));
    }
  }, [error, t]);

  return (
    <Modal
      isOpen={approveReleaseModal}
      onClose={closeModal}
      heading={t('pages.review.approve.heading', { title: selectedRelease?.title ?? '' })}
    >
      <article className="w-full flex flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t(selectedRelease?.revisionOfId ? 'releaseChange.approved.body' : 'pages.review.approve.body')}
        </p>
        <ActionRow>
          <Button
            onClick={(e) => {
              e.preventDefault();
              closeModal();
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            primary
            submit
            isLoading={isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (selectedRelease?.id) {
                approveRelease({ id: selectedRelease.id, checklist });
              }
            }}
          >
            {t('pages.review.approveRelease')}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default ApproveRelease;
