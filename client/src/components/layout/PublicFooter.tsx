import { FC } from 'react';
import { Link } from 'react-router-dom';
import LensLogo from '/logo-mark.png';
import LanguageSelector from '@/components/inputs/LanguageSelector';
import { useI18n } from '@/i18n/i18n';

const linkClassName = 'link-sweep type-body text-(--muted) hover:text-(--ink)';

const PublicFooter: FC = () => {
  const { t } = useI18n();
  const productLinks = [
    { label: t('nav.howItWorks'), href: '/#how-it-works' },
    { label: t('nav.pricing'), href: '/#pricing' },
    { label: t('nav.faq'), href: '/#faq' },
  ];
  const accountLinks = [
    { label: t('nav.createAccount'), to: '/auth/signup' },
    { label: t('nav.signIn'), to: '/auth/login' },
  ];
  const legalLinks = [
    { label: t('footer.privacy'), to: '/privacy-policy' },
    { label: t('footer.terms'), to: '/terms-of-service' },
    { label: t('footer.artistAgreement'), to: '/artist-agreement' },
  ];

  return (
  <footer id="contact" className="bg-(--paper)" role="contentinfo">
    <div className="app-container grid grid-cols-2 gap-10 py-16 md:grid-cols-4" data-reveal>
      <div className="col-span-2 md:col-span-1">
        <Link
          to="/"
          aria-label={t('nav.home')}
          className="block w-fit rounded-(--radius-control)"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <img src={LensLogo} alt="Lens Music" className="h-5 w-auto" />
        </Link>
        <p className="mt-4 max-w-[28ch] type-meta">
          {t('footer.description')}
        </p>
      </div>

      <nav aria-label={t('footer.product')}>
        <p className="equipment-label">{t('footer.product')}</p>
        <ul className="mt-4 flex list-none flex-col gap-3 p-0" role="list">
          {productLinks.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={linkClassName}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label={t('footer.account')}>
        <p className="equipment-label">{t('footer.account')}</p>
        <ul className="mt-4 flex list-none flex-col gap-3 p-0" role="list">
          {accountLinks.map(({ label, to }) => (
            <li key={label}>
              <Link to={to} className={linkClassName}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label={t('footer.legal')}>
        <p className="equipment-label">{t('footer.legal')}</p>
        <ul className="mt-4 flex list-none flex-col gap-3 p-0" role="list">
          {legalLinks.map(({ label, to }) => (
            <li key={label}>
              <Link to={to} className={linkClassName}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>

    <div className="app-container flex flex-wrap items-center justify-between gap-4 pb-10">
      <p className="type-meta">© {new Date().getFullYear()} Lens Music</p>
      <LanguageSelector />
    </div>
  </footer>
  );
};

export default PublicFooter;
