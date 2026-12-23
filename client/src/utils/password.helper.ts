export const PASSWORD_MIN_BYTES = 10;
export const PASSWORD_MAX_BYTES = 72;

export type PasswordProblem = 'short' | 'long' | 'email' | 'common';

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

type Translate = (key: string) => string;

/** A form rule for a password someone is choosing. */
export const newPasswordRule = (t: Translate, email?: string | null) => (value: string): true | string => {
  const problem = passwordProblem(value, email);
  return problem ? t(`auth.passwordProblem.${problem}`) : true;
};

/** Why the API refused a password, in the reader's language, or null when it refused something else. */
export const passwordRefusal = (error: unknown, t: Translate): string | null => {
  const code = (error as { data?: { errorCode?: unknown } } | null)?.data?.errorCode;
  const reason = typeof code === 'string' ? /^password\.(short|long|email|common)$/.exec(code)?.[1] : undefined;
  return reason ? t(`auth.passwordProblem.${reason}`) : null;
};
