import CheckDrawing from './drawings/CheckDrawing';
import StoresDrawing from './drawings/StoresDrawing';
import UploadDrawing from './drawings/UploadDrawing';
import { landingSectionClassName } from './landingShared';
import { useI18n } from '@/i18n/i18n';

/** The path of a release, in the order it happens. */
export default function HowItWorksSection() {
  const { t } = useI18n();
  const steps = [
    { title: t('landing.how.uploadTitle'), text: t('landing.how.uploadText'), Drawing: UploadDrawing },
    { title: t('landing.how.checkTitle'), text: t('landing.how.checkText'), Drawing: CheckDrawing },
    { title: t('landing.how.liveTitle'), text: t('landing.how.liveText'), Drawing: StoresDrawing },
  ];

  return (
    <section
      id="how-it-works"
      className={landingSectionClassName}
      aria-labelledby="how-it-works-heading"
    >
      <div className="app-container">
        <h2 id="how-it-works-heading" className="type-display">
          {t('landing.how.title')}
        </h2>

        <ol className="mt-12 grid list-none gap-x-12 gap-y-14 p-0 md:mt-16 md:grid-cols-3" role="list">
          {steps.map(({ title, text, Drawing }, index) => (
            <li key={title}>
              <Drawing className="h-40 w-auto text-(--ink) md:h-48" />
              <h3 className="mt-8 flex items-baseline gap-3 type-h2">
                <span className="tabular text-(--signal)">{index + 1}</span>
                {title}
              </h3>
              <p className="mt-3 max-w-[40ch] type-body-lg text-(--muted)">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
