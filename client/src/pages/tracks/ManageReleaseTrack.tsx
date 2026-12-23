import StatusBadge from "@/components/feedbacks/StatusBadge";
import Button from "@/components/inputs/Button";
import { ActionRow, BackButton, PageFooter } from "@/components/layout/PageFooter";
import PageHeader from "@/components/layout/PageHeader";
import Modal from "@/components/modals/Modal";
import { PERMISSIONS } from "@/constants/permission.constants";
import UserLayout from "@/containers/UserLayout";
import { useCan } from "@/hooks/auth/useCan";
import { useGetRelease } from "@/hooks/releases/release.hooks";
import {
  useDeleteTrackAudio,
  useGetTrack,
  useUpdateTrack,
  useValidateTrack,
} from "@/hooks/tracks/track.hooks";
import {
  useCreateBulkTrackContributors,
  useDeleteTrackContributor,
  useFetchTrackContributors,
  useUpdateTrackContributor,
} from "@/hooks/tracks/track-contributor.hooks";
import useTrackAudioUpload from "@/hooks/tracks/useTrackAudioUpload";
import { useI18n } from "@/i18n/i18n";
import { useAppSelector } from "@/state/hooks";
import { ContributorRole } from "@/types/models/releaseContributor.types";
import { TrackContributor } from "@/types/models/track.types";
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useDeleteLyricsMutation } from "@/state/api/apiMutationSlice";
import { useLazyFetchContributorsQuery } from "@/state/api/apiQuerySlice";
import { Contributor } from "@/types/models/contributor.types";
import TrackAdminSettings from "./components/TrackAdminSettings";
import TrackAudioPanel from "./components/TrackAudioPanel";
import TrackContributorsPanel from "./components/TrackContributorsPanel";
import TrackDetailsForm from "./components/TrackDetailsForm";
import TrackCopyrightLinesForm from "./components/TrackCopyrightLinesForm";
import TrackSplitsPanel from "./components/TrackSplitsPanel";
import TrackLyricsPanel from "./components/TrackLyricsPanel";
import {
  defaultFormValues,
  FormValues,
  getFormDefaults,
  MIN_CONTRIBUTOR_SEARCH_CHARS,
  ValidationResult,
} from "./components/trackForm.helpers";
import { formatTrackLyricsLabel } from "./components/trackLyrics.helpers";
import useTrackMetadataAutosave from "./components/useTrackMetadataAutosave";
import { Lyrics } from "@/types/models/lyrics.types";
import { getContributorSearchName } from "@/utils/contributorCredit.helper";

const ManageReleaseTrack = () => {
  const { t } = useI18n();
  const can = useCan();
  const { id, trackId } = useParams();
  const navigate = useNavigate();
  const { control, getValues, reset } = useForm<FormValues>({
    defaultValues: defaultFormValues,
  });
  const { track } = useAppSelector((state) => state.track);
  const { release } = useAppSelector((state) => state.release);
  const { getTrack } = useGetTrack();
  const { getRelease } = useGetRelease();
  const { updateTrack, isLoading: isUpdatingTrack } = useUpdateTrack();
  const {
    uploadAudio,
    progress: uploadProgress,
    phase: uploadPhase,
    isUploading: isUploadingAudio,
    isComplete: isUploadComplete,
    reset: resetUpload,
  } = useTrackAudioUpload();
  const { deleteTrackAudio, isLoading: isDeletingAudio } =
    useDeleteTrackAudio();
  const { validateTrack, isLoading: isValidatingTrack } = useValidateTrack();
  const { fetchTrackContributors, data: trackContributorsData } =
    useFetchTrackContributors();
  const { createBulkTrackContributors, isLoading: isCreatingContributor } =
    useCreateBulkTrackContributors();
  const { deleteTrackContributor, isLoading: isDeletingContributor } =
    useDeleteTrackContributor();
  const { updateTrackContributor, isLoading: isUpdatingContributorSequence } =
    useUpdateTrackContributor();
  const [deleteLyrics, { isLoading: isDeletingLyrics }] =
    useDeleteLyricsMutation();
  const [fetchContributors, { isFetching: isSearchingContributors }] =
    useLazyFetchContributorsQuery();
  const [validationResult, setValidationResult] =
    useState<ValidationResult | null>(null);
  const [selectedContributorId, setSelectedContributorId] = useState("");
  const [selectedContributorRoles, setSelectedContributorRoles] = useState<
    ContributorRole[]
  >([]);
  const [selectedContributorLabel, setSelectedContributorLabel] = useState("");
  const [contributorSearchTerm, setContributorSearchTerm] = useState("");
  const [contributorSearchResults, setContributorSearchResults] = useState<
    Contributor[]
  >([]);
  const [isContributorSearchPending, setIsContributorSearchPending] =
    useState(false);
  const [uploadFileName, setUploadFileName] = useState("");
  const [lyricsToDelete, setLyricsToDelete] = useState<Lyrics | null>(null);
  const latestSearchRequestRef = useRef(0);

  useEffect(() => {
    if (trackId) {
      getTrack({ id: trackId });
      fetchTrackContributors({ trackId });
    }
    if (id) {
      getRelease({ id });
    }
  }, [fetchTrackContributors, getRelease, getTrack, id, trackId]);

  useEffect(() => {
    reset(getFormDefaults(track));
  }, [reset, track]);

  useEffect(() => {
    const trimmedSearchTerm = contributorSearchTerm.trim();

    if (trimmedSearchTerm.length < MIN_CONTRIBUTOR_SEARCH_CHARS) {
      setContributorSearchResults([]);
      setIsContributorSearchPending(false);
      return;
    }

    if (
      selectedContributorId &&
      trimmedSearchTerm === selectedContributorLabel
    ) {
      setContributorSearchResults([]);
      setIsContributorSearchPending(false);
      return;
    }

    const requestId = latestSearchRequestRef.current + 1;
    latestSearchRequestRef.current = requestId;

    setIsContributorSearchPending(true);

    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetchContributors({
            page: 0,
            size: 10,
            searchKey: trimmedSearchTerm,
            includeShared: true,
          }).unwrap();

          if (latestSearchRequestRef.current !== requestId) {
            return;
          }

          setContributorSearchResults(response?.data?.rows ?? []);
        } catch (error) {
          if (latestSearchRequestRef.current !== requestId) {
            return;
          }

          setContributorSearchResults([]);
          const errorMessage =
            (error as { data?: { message?: string } })?.data?.message ||
            t("pages.tracks.toast.searchError");
          toast.error(errorMessage);
        } finally {
          if (latestSearchRequestRef.current === requestId) {
            setIsContributorSearchPending(false);
          }
        }
      })();
    }, 2000);

    return () => {
      window.clearTimeout(timeout);
      setIsContributorSearchPending(false);
    };
  }, [
    t,
    contributorSearchTerm,
    fetchContributors,
    selectedContributorId,
    selectedContributorLabel,
  ]);

  const resetValidationResult = useCallback(() => {
    setValidationResult(null);
  }, []);
  const handleSaveError = useCallback(
    (message?: string) => {
      toast.error(message || t("pages.tracks.toast.saveError"));
    },
    [t],
  );
  const { detailState, persistFieldUpdate, rightsState } =
    useTrackMetadataAutosave({
      track,
      trackId,
      getValues,
      getTrack,
      updateTrack,
      onResetValidationResult: resetValidationResult,
      onError: handleSaveError,
    });

  const handleValidateTrack = useCallback(async () => {
    if (!trackId || !id) return;
    try {
      const response = await validateTrack({ id: trackId }).unwrap();
      setValidationResult(response.data);

      if (response.data?.valid) {
        toast.success(t("pages.tracks.toast.validated"));
        navigate(`/releases/${id}/wizard`);
      }
    } catch (error) {
      const errorMessage =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.tracks.toast.validateError");
      toast.error(errorMessage);
    }
  }, [id, navigate, t, trackId, validateTrack]);

  const handleAudioUpload = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file || !trackId) return;
      resetValidationResult();
      setUploadFileName(file.name);
      try {
        await uploadAudio(trackId, file);
        await getTrack({ id: trackId });
        toast.success(t("pages.tracks.toast.audioUploaded"));
        setTimeout(() => resetUpload(), 3000);
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : t("pages.tracks.toast.audioUploadError");
        toast.error(errorMessage);
        resetUpload();
      } finally {
        event.target.value = "";
      }
    },
    [getTrack, resetUpload, resetValidationResult, t, trackId, uploadAudio],
  );

  const handleDeleteAudio = useCallback(
    async (audioFileId: string) => {
      if (!trackId) return;
      resetValidationResult();
      try {
        await deleteTrackAudio({ id: trackId, audioFileId }).unwrap();
        await getTrack({ id: trackId });
        toast.success(t("pages.tracks.toast.audioRemoved"));
      } catch (error) {
        const errorMessage =
          (error as { data?: { message?: string } })?.data?.message ||
          t("pages.tracks.toast.audioRemoveError");
        toast.error(errorMessage);
      }
    },
    [deleteTrackAudio, getTrack, resetValidationResult, t, trackId],
  );

  const handleAddContributor = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!trackId || !selectedContributorId) {
        toast.error(t("pages.tracks.toast.selectContributor"));
        return;
      }
      if (selectedContributorRoles.length === 0) {
        toast.error(t("pages.tracks.toast.selectRole"));
        return;
      }
      resetValidationResult();
      try {
        const response = await createBulkTrackContributors({
          trackId,
          contributorId: selectedContributorId,
          roles: selectedContributorRoles,
        }).unwrap();
        await fetchTrackContributors({ trackId });
        setSelectedContributorId("");
        setSelectedContributorLabel("");
        setSelectedContributorRoles([]);
        setContributorSearchTerm("");
        setContributorSearchResults([]);
        const addedCount = response?.data?.createdRoles?.length ?? 0;
        toast.success(
          addedCount === 0
            ? t("pages.tracks.toast.rolesExist")
            : t(
                addedCount === 1
                  ? "pages.tracks.toast.roleAdded"
                  : "pages.tracks.toast.rolesAdded",
                { count: addedCount },
              ),
        );
      } catch (error) {
        const errorMessage =
          (error as { data?: { message?: string } })?.data?.message ||
          t("pages.tracks.toast.addContributorError");
        toast.error(errorMessage);
      }
    },
    [
      createBulkTrackContributors,
      fetchTrackContributors,
      resetValidationResult,
      selectedContributorId,
      selectedContributorRoles,
      t,
      trackId,
    ],
  );

  const handleContributorSearchChange = useCallback(
    (value: string) => {
      setContributorSearchTerm(value);
      if (selectedContributorId && value !== selectedContributorLabel) {
        setSelectedContributorId("");
        setSelectedContributorLabel("");
        setSelectedContributorRoles([]);
      }
    },
    [selectedContributorId, selectedContributorLabel],
  );

  const handleSelectContributor = useCallback((contributor: Contributor) => {
    const label = getContributorSearchName(contributor);
    setSelectedContributorId(contributor.id);
    setSelectedContributorLabel(label);
    setContributorSearchTerm(label);
    setContributorSearchResults([]);
    setSelectedContributorRoles([]);
  }, []);

  const handleUpdateContributorSequence = useCallback(
    async (trackContributorId: string, sequenceNumber: number | undefined) => {
      if (
        !trackId ||
        sequenceNumber === undefined ||
        Number.isNaN(sequenceNumber)
      ) {
        return;
      }
      const current = trackContributorsData?.data?.find(
        (tc: TrackContributor) => tc.id === trackContributorId,
      );
      if (current?.sequenceNumber === sequenceNumber) return;
      resetValidationResult();
      try {
        await updateTrackContributor({
          id: trackContributorId,
          body: { sequenceNumber },
        }).unwrap();
        await fetchTrackContributors({ trackId });
      } catch (error) {
        const errorMessage =
          (error as { data?: { message?: string } })?.data?.message ||
          t("pages.tracks.toast.orderError");
        toast.error(errorMessage);
      }
    },
    [
      fetchTrackContributors,
      resetValidationResult,
      t,
      trackContributorsData?.data,
      trackId,
      updateTrackContributor,
    ],
  );

  const handleDeleteContributor = useCallback(
    async (trackContributorId: string) => {
      if (!trackId) return;
      resetValidationResult();
      try {
        await deleteTrackContributor({ id: trackContributorId }).unwrap();
        await fetchTrackContributors({ trackId });
        toast.success(t("pages.tracks.toast.contributorRemoved"));
      } catch (error) {
        const errorMessage =
          (error as { data?: { message?: string } })?.data?.message ||
          t("pages.tracks.toast.removeContributorError");
        toast.error(errorMessage);
      }
    },
    [
      deleteTrackContributor,
      fetchTrackContributors,
      resetValidationResult,
      t,
      trackId,
    ],
  );

  const handleDeleteLyrics = useCallback(async () => {
    if (!trackId || !lyricsToDelete) return;
    resetValidationResult();
    try {
      await deleteLyrics({ id: lyricsToDelete.id }).unwrap();
      await getTrack({ id: trackId });
      toast.success(t("pages.tracks.toast.lyricsDeleted"));
      setLyricsToDelete(null);
    } catch (error) {
      const errorMessage =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.tracks.toast.lyricsDeleteError");
      toast.error(errorMessage);
    }
  }, [deleteLyrics, getTrack, lyricsToDelete, resetValidationResult, t, trackId]);

  const trackTitle = track?.title || t("pages.tracks.editor.fallbackTitle");
  const lyricsToDeleteLabel = lyricsToDelete
    ? formatTrackLyricsLabel(lyricsToDelete)
    : "";

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.releases"), to: "/releases" },
        {
          label: release?.title || t("pages.releaseDetails.fallbackTitle"),
          to: id ? `/releases/${id}/wizard` : undefined,
        },
        { label: trackTitle },
      ]}
    >
      <PageHeader
        title={trackTitle}
        description={t("pages.tracks.editor.description")}
        meta={track?.status ? <StatusBadge status={track.status} /> : undefined}
      />

      <div className="flex w-full flex-col gap-8">
        <TrackDetailsForm
          control={control}
          saveState={detailState}
          isFixed={Boolean(track?.revisionOfId)}
          onPersistField={persistFieldUpdate}
        />

        <TrackCopyrightLinesForm
          control={control}
          saveState={rightsState}
          onPersistField={persistFieldUpdate}
        />

        <TrackAudioPanel
          track={track}
          isUploadingAudio={isUploadingAudio}
          isDeletingAudio={isDeletingAudio}
          uploadProgress={uploadProgress}
          uploadPhase={uploadPhase}
          isUploadComplete={isUploadComplete}
          uploadFileName={uploadFileName}
          onAudioUpload={handleAudioUpload}
          onDeleteAudio={handleDeleteAudio}
          onSyncLyrics={() => {
            if (!trackId) return;
            navigate(`/lyrics/sync?trackId=${trackId}`);
          }}
        />

        <TrackContributorsPanel
          contributorSearchTerm={contributorSearchTerm}
          contributorSearchResults={contributorSearchResults}
          selectedContributorId={selectedContributorId}
          selectedContributorRoles={selectedContributorRoles}
          trackContributors={trackContributorsData?.data ?? []}
          isSearchingContributors={
            isContributorSearchPending || isSearchingContributors
          }
          isCreatingContributor={isCreatingContributor}
          isDeletingContributor={isDeletingContributor}
          onContributorSearchChange={handleContributorSearchChange}
          onSelectContributor={handleSelectContributor}
          onSelectRoles={setSelectedContributorRoles}
          onAddContributor={handleAddContributor}
          onDeleteContributor={handleDeleteContributor}
          onUpdateSequence={handleUpdateContributorSequence}
          isUpdatingSequence={isUpdatingContributorSequence}
        />

        <TrackLyricsPanel
          lyrics={track?.lyrics ?? []}
          isDeleting={isDeletingLyrics}
          onOpenSync={(lyricsId) => {
            if (!trackId) return;
            navigate(`/lyrics/sync?trackId=${trackId}&lyricsId=${lyricsId}`);
          }}
          onDelete={setLyricsToDelete}
        />

        {/* A split is agreed on the song itself, not on a draft of changes to it. */}
        {trackId && track && !track.revisionOfId && (
          <TrackSplitsPanel trackId={trackId} workspaceId={release?.workspaceId} />
        )}

        {can(PERMISSIONS.MANAGE_ALL_RELEASES) ? (
          <TrackAdminSettings
            control={control}
            trackId={trackId}
            onPersistField={persistFieldUpdate}
          />
        ) : null}

        {validationResult && (
          <aside
            className={`rounded-md px-4 py-3 ${
              validationResult.valid
                ? "bg-(--success-soft)"
                : "bg-(--danger-soft)"
            }`}
            aria-live="polite"
            id="validation-result"
          >
            <p className="type-body text-(--ink)">
              {validationResult.valid
                ? t("pages.tracks.validation.complete")
                : t("pages.tracks.validation.incomplete")}
            </p>
            {!validationResult.valid && (
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {validationResult.errors.map((error) => (
                  <li className="type-body text-(--ink)" key={error}>
                    {error}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        <PageFooter
          back={
            <BackButton
              size="lg"
              onClick={(event) => {
                event.preventDefault();
                navigate(-1);
              }}
            >
              {t("action.back")}
            </BackButton>
          }
          actions={
            <>
              {isUpdatingTrack && (
                <p className="type-meta" aria-live="polite">
                  {t("pages.tracks.save.saving")}
                </p>
              )}
              <Button
                primary
                size="lg"
                isLoading={isValidatingTrack}
                onClick={() => void handleValidateTrack()}
              >
                {t("pages.tracks.editor.validate")}
              </Button>
            </>
          }
        />
      </div>

      <Modal
        isOpen={Boolean(lyricsToDelete)}
        onClose={() => setLyricsToDelete(null)}
        heading={t("pages.tracks.lyrics.deleteTitle", {
          name: lyricsToDeleteLabel,
        })}
      >
        <div className="flex flex-col gap-5">
          <p className="type-body text-(--muted)">
            {t("pages.tracks.lyrics.deleteBody", { name: lyricsToDeleteLabel })}
          </p>
          <ActionRow>
            <Button
              type="button"
              onClick={() => setLyricsToDelete(null)}
            >
              {t("pages.tracks.cancel")}
            </Button>
            <Button
              danger
              isLoading={isDeletingLyrics}
              onClick={() => void handleDeleteLyrics()}
            >
              {t("pages.tracks.lyrics.deleteConfirm")}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </UserLayout>
  );
};

export default ManageReleaseTrack;
