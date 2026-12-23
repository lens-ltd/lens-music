import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Select from "@/components/inputs/Select";
import Modal from "@/components/modals/Modal";
import { InputErrorMessage } from "@/components/feedbacks/ErrorLabels";
import { useRejectRelease } from "@/hooks/releases/release-review.hooks";
import {
  setRejectReleaseModal,
  setSelectedRelease,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { apiErrorMessage } from "@/utils/api-error";
import { useI18n } from "@/i18n/i18n";

/** Sends a release back with a reason from the list and a note for its owner. */
const RejectRelease = ({ reasons }: { reasons: string[] }) => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { rejectReleaseModal, selectedRelease } = useAppSelector(
    (state) => state.release,
  );

  const [reasonCode, setReasonCode] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const { rejectRelease, isLoading, data, isSuccess, error: requestError, reset } =
    useRejectRelease();

  const closeModal = useCallback(() => {
    dispatch(setRejectReleaseModal(false));
    dispatch(setSelectedRelease(undefined));
    setReasonCode("");
    setReviewNotes("");
    setError(undefined);
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t('pages.review.reject.done'));
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal, t]);

  useEffect(() => {
    if (requestError) {
      toast.error(apiErrorMessage(requestError, t('pages.review.reject.failed')));
    }
  }, [requestError, t]);

  const handleSubmit = () => {
    if (!selectedRelease?.id) return;
    if (!reasonCode) {
      setError(t('pages.review.reject.reasonRequired'));
      return;
    }
    if (!reviewNotes.trim()) {
      setError(t('pages.review.reject.required'));
      return;
    }
    setError(undefined);
    rejectRelease({ id: selectedRelease.id, reasonCode, reviewNotes: reviewNotes.trim() });
  };

  return (
    <Modal
      isOpen={rejectReleaseModal}
      onClose={closeModal}
      heading={t('pages.review.reject.heading', { title: selectedRelease?.title ?? '' })}
    >
      <article className="w-full flex flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t('pages.review.reject.body')}
        </p>
        <Select
          label={t('pages.review.reject.reason')}
          placeholder={t('pages.review.reject.reasonPlaceholder')}
          required
          value={reasonCode}
          options={reasons.map((code) => ({ value: code, label: t(`pages.review.reason.${code}`) }))}
          onChange={(value) => {
            setReasonCode(value);
            if (error) setError(undefined);
          }}
        />
        <label className="flex flex-col gap-1.5">
          <span className="type-label text-(--ink)">
            {t('pages.review.reject.feedback')}
          </span>
          <textarea
            value={reviewNotes}
            onChange={(e) => {
              setReviewNotes(e.target.value);
              if (error) setError(undefined);
            }}
            rows={4}
            placeholder={t('pages.review.reject.placeholder')}
            className="field-chrome h-auto min-h-[88px] p-3"
          />
        </label>
        {error && <InputErrorMessage message={error} />}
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
              handleSubmit();
            }}
          >
            {t('pages.review.requestChanges')}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default RejectRelease;
