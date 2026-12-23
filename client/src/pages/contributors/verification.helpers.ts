import { VerificationRequest } from '@/types/models/verification.types';

/** i18n key of a decision reason, e.g. `pages.verification.reason.PROFILES_MATCH`. */
export const reasonKey = (code?: string | null) => `pages.verification.reason.${code ?? 'OTHER'}`;

/** Trims the links a requester typed, dropping blanks and repeats. */
export const cleanLinks = (links: string[]): string[] => [
  ...new Set(links.map((link) => link.trim()).filter(Boolean)),
];

export const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.');
  } catch {
    return false;
  }
};

/** Whether another reviewer currently holds the request. */
export const heldByOther = (
  request: Pick<VerificationRequest, 'claimedBy' | 'claimedAt'>,
  userId: string | undefined,
  claimMinutes: number,
  now: number = Date.now(),
): boolean =>
  Boolean(
    request.claimedBy &&
      request.claimedAt &&
      request.claimedBy.id !== userId &&
      now - new Date(request.claimedAt).getTime() < claimMinutes * 60_000,
  );

export const heldByMe = (
  request: Pick<VerificationRequest, 'claimedBy' | 'claimedAt'>,
  userId: string | undefined,
  claimMinutes: number,
  now: number = Date.now(),
): boolean =>
  Boolean(
    request.claimedBy &&
      request.claimedAt &&
      request.claimedBy.id === userId &&
      now - new Date(request.claimedAt).getTime() < claimMinutes * 60_000,
  );
