import PageHeader from '@/components/layout/PageHeader';
import PageTabs from '@/components/layout/PageTabs';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import AuditChanges from '@/pages/audit/AuditChanges';
import SecurityEvents from '@/pages/audit/SecurityEvents';
import { useSearchParams } from 'react-router-dom';

const AuditLogPage = () => {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const isSecurity = params.get('tab') === 'security';

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.auditLog')}
        description={t(isSecurity ? 'pages.security.description' : 'pages.audit.description')}
      />
      <PageTabs
        label={t('pages.audit.tabs')}
        tabs={[
          { to: '/audit-log', label: t('pages.audit.tab.changes'), isCurrent: !isSecurity },
          { to: '/audit-log?tab=security', label: t('pages.audit.tab.security'), isCurrent: isSecurity },
        ]}
      />
      {isSecurity ? <SecurityEvents /> : <AuditChanges />}
    </UserLayout>
  );
};

export default AuditLogPage;
