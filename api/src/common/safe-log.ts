import { QueryFailedError } from 'typeorm';

const EMAIL = /[^\s"'<>()=,:;]+@[^\s"'<>()=,:;]+/g;

/** The text with its email addresses taken out. */
export const withoutEmails = (text: string): string => text.replace(EMAIL, '[email]');

/** What an error says, fit for the log. */
export const errorText = (error: unknown): string =>
  withoutEmails(error instanceof Error ? error.message : String(error));

/**
 * An error as it may be logged. A database error keeps its query, but not the
 * values sent with it or the row it names: those can hold personal details.
 */
export const loggableError = (error: unknown): Record<string, unknown> => {
  if (!(error instanceof Error)) return { message: errorText(error) };
  const shown = { type: error.name, message: errorText(error), stack: withoutEmails(error.stack ?? '') };
  if (!(error instanceof QueryFailedError)) return shown;
  const { code, table, column, constraint } = error.driverError as unknown as Record<string, unknown>;
  return { ...shown, query: withoutEmails(error.query ?? ''), code, table, column, constraint };
};
