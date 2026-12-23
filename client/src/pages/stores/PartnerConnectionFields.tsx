import Input from '@/components/inputs/Input';
import { useI18n } from '@/i18n/i18n';
import { DeliveryPartnerKind } from '@/types/models/delivery.types';
import { CONNECTION_FIELDS, ConnectionForm } from './partnerConnection';

const PLACEHOLDERS: Partial<ConnectionForm> = {
  host: 'sftp.partner.example',
  port: '22',
  hostKey: 'SHA256:…',
  baseUrl: 'https://api.partner.example/v1',
};

interface PartnerConnectionFieldsProps {
  kind: DeliveryPartnerKind;
  value: ConnectionForm;
  onChange: (value: ConnectionForm) => void;
}

/** Where a partner's server is. The host must also be allowed in the server settings. */
const PartnerConnectionFields = ({ kind, value, onChange }: PartnerConnectionFieldsProps) => {
  const { t } = useI18n();
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {CONNECTION_FIELDS[kind].map((field) => (
          <div key={field} className={['username', 'hostKey'].includes(field) || kind === 'REST' ? 'sm:col-span-2' : ''}>
            <Input
              label={t(`partners.connection.${field}`)}
              value={value[field]}
              type={field === 'port' ? 'number' : 'text'}
              placeholder={PLACEHOLDERS[field]}
              autoComplete="off"
              onChange={(event) => onChange({ ...value, [field]: event.target.value })}
            />
          </div>
        ))}
      </div>
      <p className="type-meta">{t(`partners.connection.hint.${kind.toLowerCase()}`)}</p>
    </>
  );
};

export default PartnerConnectionFields;
