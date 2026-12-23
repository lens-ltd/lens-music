import { COMMON_PASSWORDS } from '../constants/common-passwords.constants';

export const PASSWORD_MIN_BYTES = 10;
/** bcrypt ignores everything after this. */
export const PASSWORD_MAX_BYTES = 72;

const LOOK_ALIKES: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

const isCommon = (password: string): boolean => {
  const lower = password.toLowerCase();
  const stem = lower.replace(/[^a-z]+$/, '');
  const candidates = [lower, stem].filter(Boolean);
  return candidates.some(
    (value) =>
      COMMON_PASSWORDS.has(value) ||
      COMMON_PASSWORDS.has(value.replace(/[013457@$!]/g, (character) => LOOK_ALIKES[character])),
  );
};

export interface PasswordProblem {
  /** The site has its own words for each, in the reader's language. */
  code: 'short' | 'long' | 'email' | 'common';
  message: string;
}

/**
 * What is wrong with a new password, or null when it may be used. Length and
 * not being easy to guess are all that is asked: no required symbols and no
 * expiry. `client/src/utils/password.helper.ts` mirrors all of it but the list.
 */
export const passwordProblem = (password: string, email?: string | null): PasswordProblem | null => {
  const bytes = Buffer.byteLength(password ?? '', 'utf8');
  if (bytes < PASSWORD_MIN_BYTES) return { code: 'short', message: `Password must be at least ${PASSWORD_MIN_BYTES} characters` };
  if (bytes > PASSWORD_MAX_BYTES) return { code: 'long', message: `Password must be at most ${PASSWORD_MAX_BYTES} characters` };
  const emailName = email?.split('@')[0]?.trim().toLowerCase();
  if (emailName && emailName.length >= 4 && password.toLowerCase().includes(emailName)) {
    return { code: 'email', message: 'Password must not contain your email name' };
  }
  if (isCommon(password)) return { code: 'common', message: 'This password is too common. Choose another one' };
  return null;
};
