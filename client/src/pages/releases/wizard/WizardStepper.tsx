import { LuCheck } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { useWizard } from './wizard.context';
import { blockersIn, WIZARD_STEPS } from './wizard.helpers';

/**
 * The three steps, in the top bar. Each is a link: the wizard never holds an
 * artist on a step. A step with nothing missing shows a tick.
 */
const WizardStepper = () => {
  const { t } = useI18n();
  const { step, goToStep, issues, readiness } = useWizard();
  const index = WIZARD_STEPS.indexOf(step);

  return (
    <nav aria-label={t('wizard.steps.label')}>
      <ol className="hidden items-center gap-1 md:flex">
        {WIZARD_STEPS.map((name, position) => {
          const current = name === step;
          const complete =
            Boolean(readiness) &&
            name !== 'review' &&
            blockersIn(issues, name).length === 0;
          return (
            <li key={name}>
              <button
                type="button"
                onClick={() => goToStep(name)}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex h-(--control-sm) cursor-pointer items-center gap-1.5 rounded-md px-2.5 type-body transition-colors hover:bg-(--surface)',
                  current ? 'text-(--ink)' : 'text-(--muted)',
                )}
              >
                <span
                  className={cn(
                    'flex size-4 items-center justify-center rounded-full type-meta',
                    current
                      ? 'bg-(--ink) text-(--paper)'
                      : 'bg-(--surface) text-(--muted)',
                  )}
                  aria-hidden="true"
                >
                  {complete && !current ? <LuCheck className="size-3" /> : position + 1}
                </span>
                {t(`wizard.steps.${name}`)}
                {complete && <span className="sr-only">{t('wizard.steps.complete')}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="type-body text-(--muted) md:hidden">
        {t('wizard.steps.position', { current: index + 1, total: WIZARD_STEPS.length })}
      </p>
    </nav>
  );
};

export default WizardStepper;
