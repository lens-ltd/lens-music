import { downloadFile } from '@/utils/download.helper';

type Translate = (key: string, variables?: Record<string, string | number>) => string;

/** How long ago something happened, in the largest unit that fits. */
export const formatAge = (date: string | null | undefined, t: Translate): string => {
  if (!date) return '—';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60_000));
  if (minutes < 1) return t('time.justNow');
  if (minutes < 60) return t('time.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hours', { count: hours });
  const days = Math.floor(hours / 24);
  return t(days === 1 ? 'time.day' : 'time.days', { count: days });
};

export const formatBytes = (bytes: number | null | undefined): string => {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

export const downloadDeliveryPackage = (deliveryId: string, fileName: string) =>
  downloadFile(`/deliveries/${deliveryId}/package`, fileName);
