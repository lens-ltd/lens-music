import Button from "@/components/inputs/Button";
import Modal from "@/components/modals/Modal";
import { LANGUAGES_LIST } from "@/constants/languages.constants";
import { useI18n } from "@/i18n/i18n";
import { useDeleteLyrics } from "@/hooks/lyrics/lyrics.hooks";
import {
  removeLyricsFromList,
  setDeleteLyricsModal,
  setSelectedLyrics,
} from "@/state/features/lyricSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

const DeleteLyrics = () => {
  const { t } = useI18n();
  // STATE VARIABLES
  const dispatch = useAppDispatch();
  const { deleteLyricsModal, selectedLyrics } = useAppSelector(
    (state) => state.lyric,
  );

  // NAVIGATION
  const [searchParams, setSearchParams] = useSearchParams();

  // DELETE LYRICS
  const { deleteLyrics, isLoading, data, isSuccess, reset } = useDeleteLyrics();

  // CLOSE MODAL
  const closeModal = useCallback(() => {
    dispatch(setDeleteLyricsModal(false));
    dispatch(setSelectedLyrics(undefined));
    reset();
  }, [dispatch, reset]);

  useEffect(() => {
    if (isSuccess) {
      if (data?.message && selectedLyrics?.id) {
        toast.success(data?.message);
        dispatch(removeLyricsFromList(selectedLyrics.id));
        if (searchParams.get("lyricsId") === selectedLyrics.id) {
          setSearchParams((params) => {
            const next = new URLSearchParams(params);
            next.delete("lyricsId");
            return next;
          });
        }
        dispatch(setSelectedLyrics(undefined));
      }
      reset();
      closeModal();
    }
  }, [
    isSuccess,
    data,
    reset,
    closeModal,
    selectedLyrics,
    searchParams,
    setSearchParams,
    dispatch,
  ]);

  const languageName =
    LANGUAGES_LIST.find((language) => language.code === selectedLyrics?.language)
      ?.name ??
    selectedLyrics?.language ??
    "";

  return (
    <Modal
      isOpen={deleteLyricsModal}
      onClose={closeModal}
      heading={t("pages.lyrics.delete.title", { language: languageName })}
    >
      <div className="flex w-full flex-col gap-5">
        <p className="type-body text-(--muted)">
          {t("pages.lyrics.delete.body", { language: languageName })}
        </p>
        <footer className="flex flex-col gap-2">
          <Button
            danger
            size="lg"
            className="w-full"
            onClick={(e) => {
              e.preventDefault();
              if (selectedLyrics?.id) {
                deleteLyrics({ id: selectedLyrics?.id });
              }
            }}
            isLoading={isLoading}
          >
            {t("pages.lyrics.delete.confirm")}
          </Button>
          <Button type="button" className="w-full" onClick={closeModal}>
            {t("pages.lyrics.cancel")}
          </Button>
        </footer>
      </div>
    </Modal>
  );
};

export default DeleteLyrics;
