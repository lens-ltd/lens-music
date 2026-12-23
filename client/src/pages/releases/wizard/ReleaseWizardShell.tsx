import { useEffect, useRef, useState } from 'react';
import { LuSlidersHorizontal, LuX } from 'react-icons/lu';
import { Button } from '@/components/ui/button';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import DetailsStep from '../wizard-steps/DetailsStep';
import MusicStep from '../wizard-steps/MusicStep';
import ReviewStep from '../wizard-steps/ReviewStep';
import ReleaseOverviewRail, { ReleaseOverviewLine } from './ReleaseOverviewRail';
import ReleaseChangeNote from './ReleaseChangeNote';
import ReleaseSetupRail from './ReleaseSetupRail';
import { useWizard } from './wizard.context';
import WizardSaveStatus from './WizardSaveStatus';
import WizardStepper from './WizardStepper';

/**
 * The wizard as an editor page (section 9): breadcrumb, stepper and saved
 * time in the top bar, the step as a document in the centre, and a right
 * rail with Overview above Setup. Under 1024px the rail is a sheet.
 */
const ReleaseWizardShell = ({
  sheetOpen,
  setSheetOpen,
}: {
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
}) => {
  const { t } = useI18n();
  const { form, step } = useWizard();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [isWide, setIsWide] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // The sheet behaves as a dialog: Escape closes it and focus starts inside.
  useEffect(() => {
    if (!sheetOpen || isWide) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen, isWide, setSheetOpen]);

  // Each step starts at its top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const asSheet = !isWide;

  return (
    <UserLayout
      variant="editor"
      breadcrumb={[
        { label: t('nav.releases'), to: '/releases' },
        { label: form.title || t('wizard.newRelease') },
      ]}
      topbarCenter={<WizardStepper />}
      topbarActions={
        <>
          <WizardSaveStatus className="hidden lg:block" />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="lg:hidden"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            <LuSlidersHorizontal className="size-4" aria-hidden="true" />
            {t('wizard.setup.title')}
          </Button>
        </>
      }
    >
      <ReleaseOverviewLine />
      <div className="flex min-h-[calc(100vh-var(--topbar))]">
        <div className="min-w-0 flex-1 bg-(--surface-sunken) px-4 py-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6">
            <h1 className="sr-only">{t(`wizard.steps.${step}`)}</h1>
            <ReleaseChangeNote />
            {step === 'music' && <MusicStep />}
            {step === 'details' && <DetailsStep />}
            {step === 'review' && <ReviewStep />}
          </div>
        </div>

        {asSheet && sheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-(--overlay)"
            onClick={() => setSheetOpen(false)}
            aria-hidden="true"
          />
        )}
        <aside
          {...(asSheet
            ? { role: 'dialog', 'aria-modal': true, 'aria-label': t('wizard.setup.title') }
            : { 'aria-label': t('wizard.rail.label') })}
          className={cn(
            'w-80 shrink-0 border-l border-(--line) bg-(--paper) px-5 py-6',
            asSheet
              ? cn(
                  'fixed inset-y-0 right-0 z-50 w-[min(22rem,100vw)] overflow-y-auto shadow-(--shadow-modal)',
                  !sheetOpen && 'hidden',
                )
              : 'sticky top-(--topbar) max-h-[calc(100vh-var(--topbar))] self-start overflow-y-auto',
          )}
        >
          {asSheet && (
            <div className="mb-4 flex justify-end">
              <button
                ref={closeButton}
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex size-(--control-sm) cursor-pointer items-center justify-center rounded-md text-(--muted) hover:bg-(--surface) hover:text-(--ink)"
                aria-label={t('wizard.setup.close')}
              >
                <LuX className="size-4" />
              </button>
            </div>
          )}
          <ReleaseOverviewRail />
          <div className="mt-6 border-t border-(--line) pt-6">
            <ReleaseSetupRail />
          </div>
        </aside>
      </div>
    </UserLayout>
  );
};

export default ReleaseWizardShell;
