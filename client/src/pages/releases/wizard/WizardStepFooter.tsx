import { ReactNode } from 'react';
import { ActionRow } from '@/components/layout/PageFooter';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/i18n';
import { useWizard } from './wizard.context';
import { WIZARD_STEPS } from './wizard.helpers';
import WizardSaveStatus from './WizardSaveStatus';

/**
 * The foot of every step: Back at the far left, the one primary at the far right. On the
 * first two steps the primary only navigates; saving is automatic.
 */
const WizardStepFooter = ({
  primary,
}: {
  /** Replaces “Continue” (the Review step's submit button). */
  primary?: ReactNode;
}) => {
  const { t } = useI18n();
  const { step, goToStep } = useWizard();
  const index = WIZARD_STEPS.indexOf(step);
  const previous = WIZARD_STEPS[index - 1];
  const next = WIZARD_STEPS[index + 1];

  return (
    <div className="mt-2 flex flex-col gap-3 border-t border-(--line) pt-5">
      <WizardSaveStatus className="lg:hidden" />
      <ActionRow>
        {previous && (
          <Button type="button" variant="secondary" onClick={() => goToStep(previous)}>
            {t('action.back')}
          </Button>
        )}
        {primary ??
          (next && (
            <Button type="button" onClick={() => goToStep(next)}>
              {t('wizard.continue')}
            </Button>
          ))}
      </ActionRow>
    </div>
  );
};

export default WizardStepFooter;
