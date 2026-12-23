import Button from "@/components/inputs/Button";
import { PageFooter } from "@/components/layout/PageFooter";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import Input from "@/components/inputs/Input";
import TextArea from "@/components/inputs/TextArea";
import UserLayout from "@/containers/UserLayout";
import { useValidateLyrics } from "@/hooks/lyrics/lyrics.hooks";
import { useGetTrack } from "@/hooks/tracks/track.hooks";
import { setLyricsGuideLinesModal } from "@/state/features/lyricSlice";
import { useCreateLyricsMutation } from "@/state/api/apiMutationSlice";
import { AppDispatch } from "@/state/store";
import { ChangeEvent, useCallback, useEffect } from "react";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import { useDispatch } from "react-redux";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import Combobox from "@/components/inputs/Combobox";
import { LANGUAGES_LIST } from "@/constants/languages.constants";
import LyricsGuidelines from "./LyricsGuidelines";

import { LuBook } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

type CreateLyricsFormValues = {
  trackId: string;
  language: string;
  content: string;
};

const CreateLyrics = () => {
  const { t } = useI18n();
  const dispatch: AppDispatch = useDispatch();

  // NAVIGATION
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const trackIdFromQuery = searchParams.get("trackId") ?? "";

  // FETCH TRACK
  const { getTrack, data: trackResponse } = useGetTrack();
  const [createLyrics, { isLoading }] = useCreateLyricsMutation();

  const {
    control,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<CreateLyricsFormValues>({
    defaultValues: {
      trackId: "",
    },
  });

  useEffect(() => {
    if (trackIdFromQuery) void getTrack({ id: trackIdFromQuery });
    setValue("language", "en");
  }, [getTrack, setValue, trackIdFromQuery]);

  // The field shows the title; the id in the address is what is sent.
  const trackTitle = trackResponse?.data?.title;
  useEffect(() => {
    if (trackTitle) setValue("trackId", trackTitle);
  }, [setValue, trackTitle]);

  const { errors: validateErrors, validateLyrics } = useValidateLyrics();

  const MAX_LINE_LENGTH = 70;

  const cleanLyrics = useCallback(
    (text: string) => {
      const lines = text.split("\n");
      const cleaned: string[] = [];
      let consecutiveBlanks = 0;

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();

        if (trimmed === "") {
          consecutiveBlanks++;
          // Keep at most one blank line (stanza separator)
          if (consecutiveBlanks <= 1) {
            cleaned.push("");
          }
          continue;
        }

        consecutiveBlanks = 0;

        if (trimmed.length <= MAX_LINE_LENGTH) {
          cleaned.push(trimmed);
        } else {
          // Word-wrap long lines
          let remaining = trimmed;
          while (remaining.length > MAX_LINE_LENGTH) {
            let breakAt = remaining.lastIndexOf(" ", MAX_LINE_LENGTH);
            if (breakAt <= 0) {
              breakAt = MAX_LINE_LENGTH;
            }
            cleaned.push(remaining.slice(0, breakAt).trimEnd());
            remaining = remaining.slice(breakAt).trimStart();
          }
          if (remaining) {
            cleaned.push(remaining);
          }
        }
      }

      // Remove leading/trailing blank lines
      while (cleaned.length > 0 && cleaned[0] === "") cleaned.shift();
      while (cleaned.length > 0 && cleaned[cleaned.length - 1] === "")
        cleaned.pop();

      const result = cleaned.join("\n");
      setValue("content", result);
      validateLyrics(result);
    },
    [setValue, validateLyrics],
  );

  const onSubmit: SubmitHandler<CreateLyricsFormValues> = async (data) => {
    try {
      const payload = {
        trackId: trackIdFromQuery,
        language: data.language || "en",
        content: data.content
          .split("\n")
          .map((line) => ({ text: line.trim() })),
      };
      const response = await createLyrics(payload).unwrap();
      toast.success(t("pages.lyrics.create.created"));
      navigate(
        `/lyrics/sync?trackId=${trackIdFromQuery}&lyricsId=${response.data.id}`,
      );
    } catch (error) {
      const errorMessage =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.lyrics.create.error");
      toast.error(errorMessage);
    }
  };

  // Lyrics belong to a track, and the list is where one is chosen.
  if (!trackIdFromQuery) return <Navigate to="/lyrics" replace />;

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.lyrics"), to: "/lyrics" },
        { label: t("breadcrumb.new") },
      ]}
    >
      <PageHeader
        title={t("pages.lyrics.add")}
        description={
          trackResponse?.data?.title
            ? t("pages.lyrics.create.descriptionFor", {
                track: trackResponse.data.title,
              })
            : t("pages.lyrics.create.description")
        }
        action={
          <Button
            icon={LuBook}
            onClick={(event) => {
              event.preventDefault();
              dispatch(setLyricsGuideLinesModal(true));
            }}
          >
            {t("pages.lyrics.guidelines")}
          </Button>
        }
      />

      <form
        className="flex w-full flex-col gap-8"
        onSubmit={handleSubmit(onSubmit)}
      >
        <SectionCard variant="open" title={t("pages.lyrics.create.details")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              name="trackId"
              control={control}
              rules={{ required: t("pages.lyrics.create.trackRequired") }}
              render={({ field }) => (
                <Input
                  {...field}
                  required
                  label={t("pages.lyrics.create.track")}
                  placeholder={t("pages.lyrics.create.trackPlaceholder")}
                  readOnly
                  errorMessage={errors.trackId?.message}
                />
              )}
            />

            <Controller
              name="language"
              control={control}
              rules={{ required: t("pages.lyrics.create.languageRequired") }}
              render={({ field }) => (
                <Combobox
                  {...field}
                  required
                  label={t("pages.lyrics.language")}
                  placeholder={t("pages.lyrics.languagePlaceholder")}
                  options={LANGUAGES_LIST.map((language) => ({
                    label: language.name,
                    value: language.code,
                  }))}
                  errorMessage={errors.language?.message}
                />
              )}
            />
          </div>
        </SectionCard>

        <SectionCard
          variant="open"
          title={t("pages.lyrics.create.content")}
          description={t("pages.lyrics.create.contentDescription")}
          action={
            <Button
              type="button"
              size="sm"
              onClick={(event) => {
                event.preventDefault();
                const content = watch("content") || "";
                if (!content.trim()) {
                  toast.error(t("pages.lyrics.create.nothingToClean"));
                  return;
                }
                cleanLyrics(content);
                toast.success(t("pages.lyrics.create.cleaned"));
              }}
            >
              {t("pages.lyrics.create.clean")}
            </Button>
          }
        >
          <Controller
            name="content"
            control={control}
            rules={{ required: t("pages.lyrics.create.contentRequired") }}
            render={({ field }) => (
              <TextArea
                resize
                {...field}
                rows={12}
                placeholder={t("pages.lyrics.contentPlaceholder")}
                onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
                  field.onChange(event);
                  validateLyrics(event.target.value);
                }}
                errorMessage={errors.content?.message}
              />
            )}
          />

          {validateErrors.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2 rounded-md bg-(--danger-soft) p-4 type-body text-(--danger)">
              {validateErrors.map((error, index) => (
                <li key={`${error}-${index}`}>{error}</li>
              ))}
            </ul>
          )}
        </SectionCard>

        <PageFooter
          back={
            <Button
              size="lg"
              onClick={(event) => {
                event.preventDefault();
                dispatch(setLyricsGuideLinesModal(false));
                navigate(-1);
              }}
            >
              {t("pages.lyrics.cancel")}
            </Button>
          }
          actions={
            <Button primary submit size="lg" isLoading={isLoading}>
              {t("pages.lyrics.create.submit")}
            </Button>
          }
        />
      </form>

      <LyricsGuidelines />
    </UserLayout>
  );
};

export default CreateLyrics;
