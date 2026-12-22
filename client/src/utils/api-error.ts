/** The message an API error carries, or the fallback. */
export const apiErrorMessage = (error: unknown, fallback: string): string => {
  const message = (error as { data?: { message?: string | string[] } })?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};
