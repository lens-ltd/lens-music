import { LuPlus } from 'react-icons/lu';
import { landingSectionClassName, reveal } from './landingShared';
import { useI18n } from '@/i18n/i18n';

export default function FAQSection() {
  const { t } = useI18n();
  const faqs = ['cost', 'stores', 'earnings', 'label', 'codes'].map((key) => [
    t(`landing.faq.${key}.q`),
    t(`landing.faq.${key}.a`),
  ]);
  return (
    <section id="faq" className={`${landingSectionClassName} bg-(--canvas)`} aria-labelledby="faq-heading">
      <div className="app-container grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <h2 id="faq-heading" className="type-h2" {...reveal(0)}>
          {t('landing.faq.title')}
        </h2>

        <div className="divide-y divide-(--line-soft)">
          {faqs.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 [&::-webkit-details-marker]:hidden">
                <span className="type-body-lg font-medium">{question}</span>
                <LuPlus
                  className="size-5 shrink-0 text-(--muted) transition-transform duration-(--dur-state) group-open:rotate-45"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-[60ch] pb-6 type-body-lg text-(--muted)">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
