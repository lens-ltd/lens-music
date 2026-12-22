import { Link, useNavigate } from 'react-router-dom';
import PublicFooter from '@/components/layout/PublicFooter';
import PublicNavbar from '@/components/layout/PublicNavbar';
import Button from '@/components/inputs/Button';
import Navbar from '@/containers/Navbar';
import { useAppSelector } from '@/state/hooks';
import { useI18n } from '@/i18n/i18n';

export default function NotFoundPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { token } = useAppSelector((state) => state.auth);

  return (
    <main className="min-h-screen bg-(--paper) text-(--ink) overflow-x-hidden">
      {token ? <Navbar standalone /> : <PublicNavbar scrolled variant="landing" />}

      <section className="app-container flex min-h-svh flex-col justify-center pt-[calc(64px+3rem)] pb-16" data-reveal>
        <p className="type-meta">{t('common.error404')}</p>
        <h1 className="mt-3 type-hero max-w-[16ch]">{t('common.notFoundTitle')}</h1>
        <p className="mt-6 max-w-[46ch] type-body text-(--muted)">
          {t('common.notFoundDescription')}
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Button primary route="/">
            {t('common.goHome')}
          </Button>
          <Button
            route="#"
            onClick={(e) => {
              e.preventDefault();
              navigate(-1);
            }}
          >
            {t('common.goBack')}
          </Button>
        </div>

        <p className="mt-10 type-meta">
          {t('common.haveQuestion')}{' '}
          <Link to="/#faq" className="link-sweep text-(--signal)">
            {t('common.readFaq')}
          </Link>
        </p>
      </section>

      <PublicFooter />
    </main>
  );
}
