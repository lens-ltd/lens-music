import Button from '@/components/inputs/Button';
import { useI18n } from '@/i18n/i18n';
import TurntableDrawing from './drawings/TurntableDrawing';

export default function CTASection() {
  const { t } = useI18n();
  return (
    <section className="bg-(--signal) py-20 text-white md:py-24" aria-labelledby="cta-heading">
      <div className="app-container flex items-center justify-between gap-12">
        <div>
          <h2 id="cta-heading" className="type-display max-w-[18ch]">
            {t('landing.cta.title')}
          </h2>
          <p className="mt-3 type-body-lg text-white">{t('landing.cta.description')}</p>
          <Button
            route="/auth/signup"
            primary
            size="lg"
            className="mt-8 bg-white text-(--signal) hover:bg-white/90 focus-visible:outline-white"
          >
            {t('nav.createAccount')}
          </Button>
        </div>
        <TurntableDrawing className="h-52 w-auto shrink-0 text-white [--sketch-accent:white] max-md:hidden lg:h-60" />
      </div>
    </section>
  );
}
