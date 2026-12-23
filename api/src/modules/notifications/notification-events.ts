/** What a person may be told about and can turn off. Security emails are not here: nobody can turn those off. */
export enum NotificationEvent {
  /** A release was approved or sent back. */
  RELEASE_REVIEW = 'RELEASE_REVIEW',
  /** An artist's verification was decided, or needs more. */
  VERIFICATION = 'VERIFICATION',
}
