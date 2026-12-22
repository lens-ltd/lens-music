import { LANGUAGES_LIST } from "@/constants/languages.constants";
import { Lyrics } from "@/types/models/lyrics.types";
import { formatDate } from "@/utils/strings.helper";

/** A lyrics version as "English · 18 Dec 2026". */
export const formatTrackLyricsLabel = (lyrics: Lyrics) => {
  const language =
    LANGUAGES_LIST.find((entry) => entry.code === lyrics.language)?.name ??
    lyrics.language.toUpperCase();
  return lyrics.createdAt
    ? `${language} · ${formatDate(lyrics.createdAt, "D MMM YYYY")}`
    : language;
};

export const sortTrackLyricsByNewest = (lyrics: Lyrics[]) =>
  [...lyrics].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() -
      new Date(first.createdAt).getTime(),
  );
