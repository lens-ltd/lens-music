export const PASSWORD_MIN_BYTES = 10;
export const PASSWORD_MAX_BYTES = 72;

export type PasswordProblem = 'short' | 'long' | 'email';

/**
 * The part of the password policy a form can check at once. The API also
 * refuses common passwords (`api/src/helpers/password-policy.helper.ts`).
 */
export const passwordProblem = (password: string, email?: string | null): PasswordProblem | null => {
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < PASSWORD_MIN_BYTES) return 'short';
  if (bytes > PASSWORD_MAX_BYTES) return 'long';
  const emailName = email?.split('@')[0]?.trim().toLowerCase();
  if (emailName && emailName.length >= 4 && password.toLowerCase().includes(emailName)) return 'email';
  return null;
};
