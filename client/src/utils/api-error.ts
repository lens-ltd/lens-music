/**
 * An error the API did not expect: its answer holds no reason, only the
 * reference its log line is found by. The caller's own words say more.
 */
export const unexpectedError = (data: unknown, fallback: string): string | undefined => {
  const { errorCode, requestId } = (data ?? {}) as { errorCode?: string; requestId?: string };
  if (errorCode !== 'UNEXPECTED') return undefined;
  return requestId ? `${fallback} (${requestId})` : fallback;
};

/** The message an API error carries, or the fallback. */
export const apiErrorMessage = (error: unknown, fallback: string): string => {
  const data = (error as { data?: { message?: string | string[] } })?.data;
  const unexpected = unexpectedError(data, fallback);
  if (unexpected) return unexpected;
  const message = data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};
