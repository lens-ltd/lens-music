/**
 * What a reviewer confirms before a release can be approved (VER-7). The API
 * refuses an approval that does not carry all of them.
 */
export const REVIEW_CHECKLIST = ['METADATA', 'AUDIO', 'ARTWORK', 'CREDITS', 'RIGHTS'] as const;
export type ReviewChecklistItem = (typeof REVIEW_CHECKLIST)[number];

/** Why a release is sent back, with the words used in the email (ADMIN-3). */
export const REVIEW_REASONS = {
  METADATA_ERROR: 'The title, dates or other details need correcting',
  MISSING_INFORMATION: 'Some information is missing',
  AUDIO_PROBLEM: 'There is a problem with the audio',
  ARTWORK_PROBLEM: 'There is a problem with the cover art',
  CREDITS_PROBLEM: 'The artists or credits need correcting',
  RIGHTS_UNCLEAR: 'It is not clear that you hold the rights',
  CONTENT_NOT_ALLOWED: 'Stores do not accept this content',
  OTHER: 'Changes are needed',
} as const;
export type ReviewReasonCode = keyof typeof REVIEW_REASONS;
export const REVIEW_REASON_CODES = Object.keys(REVIEW_REASONS) as ReviewReasonCode[];

/** A claim older than this no longer holds a review. */
export const REVIEW_CLAIM_MINUTES = 60;
