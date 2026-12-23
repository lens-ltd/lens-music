import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import PageHeader from '@/components/layout/PageHeader';
import PageTabs from '@/components/layout/PageTabs';
import { useI18n } from '@/i18n/i18n';

const TABS = [
  { to: '/settings', key: 'nav.profile' },
  { to: '/settings/security', key: 'nav.security' },
  { to: '/settings/notifications', key: 'nav.notifications' },
];

/** The head that the three settings pages share (ACCT-2). */
const SettingsHeader = ({ action }: { action?: ReactNode }) => {
  const { t } = useI18n();
  const { pathname } = useLocation();

  return (
    <>
      <PageHeader title={t('nav.settings')} description={t('settings.description')} action={action} />
      <PageTabs
        label={t('settings.tabs')}
        tabs={TABS.map(({ to, key }) => ({ to, label: t(key), isCurrent: pathname === to }))}
      />
    </>
  );
};

export default SettingsHeader;
