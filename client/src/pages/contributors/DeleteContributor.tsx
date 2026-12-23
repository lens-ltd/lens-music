import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { useDeleteContributor } from "@/hooks/contributors/contributor.hooks";
import { setDeleteContributorModal, setSelectedContributor } from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";

const DeleteContributor = () => {

    // STATE
    const dispatch = useAppDispatch();
    const { t } = useI18n();
    const { deleteContributorModal, selectedContributor } = useAppSelector((state) => state.contributor);

    // DELETE CONTRIBUTOR
    const { deleteContributor, isLoading, data, isSuccess, isError, error, reset } = useDeleteContributor();

    // CLOSE MODAL
    const closeModal = useCallback(() => {
        dispatch(setDeleteContributorModal(false));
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

    // The dialog stays open, so the person can read why and close it themselves.
    useEffect(() => {
        if (!isError) return;
        const inUse = (error as { status?: number })?.status === 409;
        toast.error(t(inUse ? 'pages.contributors.delete.inUse' : 'pages.contributors.delete.error'));
        reset();
    }, [isError, error, reset, t]);

    const name =
        getContributorName(selectedContributor) ||
        t('pages.contributors.thisContributor');

    return (
        <Modal isOpen={deleteContributorModal} onClose={closeModal} heading={t('pages.contributors.delete.title')}>
            <article className="flex w-full flex-col gap-5">
                <p className="type-body text-(--ink)">
                    {t('pages.contributors.delete.body', { name })}
                </p>
                <ActionRow>
                    <Button onClick={closeModal} disabled={isLoading}>
                        {t('pages.contributors.cancel')}
                    </Button>
                    <Button danger onClick={(e) => {
                        e.preventDefault();
                        if (selectedContributor?.id) {
                            deleteContributor({ id: selectedContributor?.id });
                        }
                    }} isLoading={isLoading}>
                        {t('action.delete')}
                    </Button>
                </ActionRow>
            </article>
        </Modal>
    )
}

export default DeleteContributor;
