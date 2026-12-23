import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import SectionCard from '@/components/layout/SectionCard';
import { Switch } from '@/components/ui/switch';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { useSetNotificationMutation } from '@/state/api/apiMutationSlice';
import { useFetchNotificationSettingsQuery } from '@/state/api/apiQuerySlice';
import type { NotificationSetting } from '@/types/models/notification.types';
import SettingsHeader from './SettingsHeader';

const NotificationsPage = () => {
  const { t } = useI18n();
  const { data, isError } = useFetchNotificationSettingsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [settings, setSettings] = useState<NotificationSetting[]>([]);
  const [save, { isLoading }] = useSetNotificationMutation();

  useEffect(() => {
    if (data) setSettings(data.data);
  }, [data]);

  const change = async (setting: NotificationSetting) => {
    try {
      setSettings((await save(setting).unwrap()).data);
      toast.success(t('settings.notifications.saved'));
    } catch {
      toast.error(t('settings.notifications.error'));
    }
  };

  return (
    <UserLayout>
      <SettingsHeader />
      <SectionCard
        variant="open"
        title={t('settings.notifications.title')}
        description={t('settings.notifications.description')}
      >
        {isError ? (
          <p role="alert" className="type-body text-(--danger)">{t('settings.notifications.loadError')}</p>
        ) : (
          <ul className="divide-y divide-(--line-soft)">
            {settings.map(({ event, email }) => (
              <li key={event} className="flex items-center justify-between gap-6 py-3">
                <div className="min-w-0">
                  <p id={`notify-${event}`} className="type-body text-(--ink)">{t(`settings.notifications.${event}`)}</p>
                  <p id={`notify-${event}-help`} className="type-meta">{t(`settings.notifications.${event}.help`)}</p>
                </div>
                <Switch
                  checked={email}
                  disabled={isLoading}
                  aria-labelledby={`notify-${event}`}
                  aria-describedby={`notify-${event}-help`}
                  onCheckedChange={(checked) => void change({ event, email: checked })}
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </UserLayout>
  );
};

export default NotificationsPage;
