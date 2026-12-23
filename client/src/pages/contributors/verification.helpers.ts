import { VerificationRequest } from '@/types/models/verification.types';
import { completeWebAddress } from '@/utils/webAddress.helper';

/** i18n key of a decision reason, e.g. `pages.verification.reason.PROFILES_MATCH`. */
export const reasonKey = (code?: string | null) => `pages.verification.reason.${code ?? 'OTHER'}`;

/** Trims and completes the links a requester typed, dropping blanks and repeats. */
export const cleanLinks = (links: string[]): string[] => [
  ...new Set(links.map(completeWebAddress).filter(Boolean)),
];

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

export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const MAX_DOCUMENTS = 3;
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** The message for a document the API would refuse, or nothing. The API reads the content itself. */
export const documentProblem = (file: Pick<File, 'type' | 'size'>): string | undefined => {
  if (!DOCUMENT_TYPES.includes(file.type)) return 'pages.verification.request.documentType';
  if (file.size > MAX_DOCUMENT_BYTES) return 'pages.verification.request.documentSize';
  return undefined;
};
