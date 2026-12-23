import Input from '@/components/inputs/Input';
import { useI18n } from '@/i18n/i18n';

/** Takes the name of an environment variable. The credential itself is never typed here. */
const SecretRefField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-1">
      <Input
        label={t('partners.secretRef')}
        value={value}
        placeholder="PARTNER_…"
        autoComplete="off"
        aria-describedby="partner-secret-hint"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id="partner-secret-hint" className="type-meta">
        {t('partners.secretRef.hint')}
      </p>
    </div>
  );
};

export default SecretRefField;
