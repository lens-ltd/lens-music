export const EMAIL_UNVERIFIED_CODE = 'email.unverified';

/**
 * True only when the API has said the address is not confirmed. A session
 * stored before this was tracked has no answer yet, and counts as confirmed.
 */
export const needsEmailConfirmation = (
  user: { emailVerified?: boolean } | null | undefined,
): boolean => user?.emailVerified === false;

/** Why a confirmation link was refused: past its date (400), or unknown or used (404). */
export const emailLinkFailure = (error: unknown): 'expired' | 'invalid' =>
  (error as { status?: unknown } | undefined)?.status === 400 ? 'expired' : 'invalid';

/** True when the API refused an action because the address is not confirmed. */
export const isEmailUnverifiedError = (error: unknown): boolean =>
  (error as { data?: { code?: unknown } } | undefined)?.data?.code === EMAIL_UNVERIFIED_CODE;
