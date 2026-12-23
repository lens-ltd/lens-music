import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import { useI18n } from '@/i18n/i18n';

/** The recovery codes, the one time they can be read. */
const RecoveryCodes = ({ codes, onDone }: { codes: string[]; onDone: () => void }) => {
  const { t } = useI18n();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast.success(t('twoStep.codes.copied'));
    } catch {
      toast.error(t('twoStep.codes.copyFailed'));
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([`Lens Music\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lens-music-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="type-card-title text-(--ink)">{t('twoStep.codes.title')}</h3>
        <p className="mt-1 max-w-[65ch] type-body text-(--muted)">{t('twoStep.codes.help')}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-md bg-(--surface) p-4 type-body tabular-nums text-(--ink)">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <ActionRow>
        <div className="flex gap-2">
          <Button onClick={() => void copy()}>{t('twoStep.codes.copy')}</Button>
          <Button onClick={download}>{t('twoStep.codes.download')}</Button>
        </div>
        <Button primary onClick={onDone}>
          {t('twoStep.codes.saved')}
        </Button>
      </ActionRow>
    </div>
  );
};

export default RecoveryCodes;
