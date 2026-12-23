export type NotificationEvent = 'RELEASE_REVIEW' | 'VERIFICATION';

export interface NotificationSetting {
  event: NotificationEvent;
  email: boolean;
}
