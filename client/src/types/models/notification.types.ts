export type NotificationEvent = 'RELEASE_REVIEW' | 'VERIFICATION';

export interface NotificationSetting {
  event: NotificationEvent;
  email: boolean;
}

/** One line under the bell. */
export interface Notification {
  id: string;
  createdAt: string;
  /** Names the sentence to show, e.g. RELEASE_LIVE. */
  kind: string;
  /** The title or name it is about. */
  subject: string;
  /** The page it opens. */
  path: string;
  readAt: string | null;
}
