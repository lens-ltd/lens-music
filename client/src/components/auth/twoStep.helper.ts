import { apiErrorMessage } from '@/utils/api-error';

const KNOWN = ['mfa.codeRefused', 'mfa.challengeExpired', 'mfa.notStarted', 'mfa.required', 'password.incorrect'];

export const errorCodeOf = (error: unknown): string | undefined =>
  (error as { data?: { errorCode?: string } } | null)?.data?.errorCode;

/** Why a step of two-step sign-in was refused, in the reader's language. */
export const twoStepError = (error: unknown, t: (key: string) => string): string => {
  const code = errorCodeOf(error);
  return code && KNOWN.includes(code) ? t(`twoStep.error.${code}`) : apiErrorMessage(error, t('twoStep.error.other'));
};
