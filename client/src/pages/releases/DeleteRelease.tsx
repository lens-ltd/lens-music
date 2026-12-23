import { ActionRow } from "@/components/layout/PageFooter";
import { useI18n } from '@/i18n/i18n';
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useDeleteRelease } from "@/hooks/releases/release.hooks";
import {
  setDeleteReleaseModal,
  setSelectedRelease,
} from "@/state/features/releaseSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";

const DeleteRelease = () => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const { deleteReleaseModal, selectedRelease } = useAppSelector(
    (state) => state.release,
  );

  const { deleteRelease, isLoading, data, isSuccess, reset } =
    useDeleteRelease();

  const closeModal = useCallback(() => {
    dispatch(setDeleteReleaseModal(false));
    dispatch(setSelectedRelease(undefined));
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
      isOpen={deleteReleaseModal}
      onClose={closeModal}
      heading={t('pages.releases.delete.heading', { title: selectedRelease?.title ?? '' })}
    >
      <article className="w-full flex flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t('pages.releases.delete.body', { title: selectedRelease?.title ?? '' })}
        </p>
        <ActionRow>
          <Button
            onClick={(event) => {
              event.preventDefault();
              closeModal();
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            danger
            onClick={(e) => {
              e.preventDefault();
              if (selectedRelease?.id) {
                deleteRelease({ id: selectedRelease?.id });
              }
            }}
            isLoading={isLoading}
          >
            {t('pages.releases.delete.confirm')}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default DeleteRelease;
