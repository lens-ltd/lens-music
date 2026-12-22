import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { useWizard } from './wizard.context';

/** “Saving”, then “Saved 12:04”. A failed save offers to try again. */
const WizardSaveStatus = ({ className }: { className?: string }) => {
  const { t, locale } = useI18n();
  const { saveState, savedAt, flush } = useWizard();

  if (saveState === 'failed') {
    return (
      <button
        type="button"
        onClick={() => void flush()}
        className={cn('cursor-pointer type-meta text-(--danger) link-sweep', className)}
      >
        {t('wizard.save.retry')}
      </button>
    );
  }

  const time = savedAt?.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return (
    <p className={cn('type-meta whitespace-nowrap', className)} role="status" aria-live="polite">
      {saveState === 'saving' || saveState === 'pending'
        ? t('wizard.save.saving')
        : time
          ? t('wizard.save.saved', { time })
          : ''}
    </p>
  );
};

export default WizardSaveStatus;
