import Button from '@/components/inputs/Button';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';

/** Shown in place of a page the signed-in user has no permission to open. */
export default function NoAccessPage() {
  const { t } = useI18n();

  return (
    <UserLayout>
      <section className="flex max-w-[52ch] flex-col items-start gap-4 py-16">
        <h1 className="type-title">{t('common.noAccessTitle')}</h1>
        <p className="type-body text-(--muted)">{t('common.noAccessDescription')}</p>
        <Button primary route="/dashboard">
          {t('common.noAccessHome')}
        </Button>
      </section>
    </UserLayout>
  );
}
