import CrateDrawing from './drawings/CrateDrawing';
import { comingTagClassName, landingSectionClassName } from './landingShared';
import { useI18n } from '@/i18n/i18n';

/** What an account holds today, for one artist and for a label. */
export default function ForArtistsAndLabelsSection() {
  const { t } = useI18n();
  const groups = ['solo', 'label'].map((group) => ({
    title: t(`landing.for.${group}.title`),
    lines: [1, 2, 3].map((line) => t(`landing.for.${group}.${line}`)),
  }));

  return (
    <section
      id="what-you-get"
      className={landingSectionClassName}
      aria-labelledby="what-you-get-heading"
    >
      <div className="app-container">
        <div className="flex items-end justify-between gap-10">
          <h2 id="what-you-get-heading" className="type-display max-w-[18ch]">
            {t('landing.for.title')}
          </h2>
          <CrateDrawing className="h-36 w-auto shrink-0 text-(--ink) max-md:hidden lg:h-44" />
        </div>

        <div className="mt-12 grid gap-x-16 gap-y-12 md:grid-cols-2">
          {groups.map(({ title, lines }) => (
            <div key={title}>
              <h3 className="type-h2">{title}</h3>
              <ul className="mt-4 list-none divide-y divide-(--line) p-0" role="list">
                {lines.map((line) => (
                  <li key={line} className="py-4 type-body-lg">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 type-body-lg text-(--muted)">
          <span className={comingTagClassName}>{t('landing.coming')}</span>
          {t('landing.for.coming')}
        </p>
      </div>
    </section>
  );
}
