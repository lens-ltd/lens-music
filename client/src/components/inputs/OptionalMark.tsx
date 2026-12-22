import { useOptionalI18n } from '@/i18n/i18n';

interface OptionalMarkProps {
  required?: boolean;
  /** A read-only field is being shown, not asked for, so it carries no mark. */
  readOnly?: boolean;
}

/**
 * Field labels mark the exception, not the rule: an optional field says
 * "(optional)" in muted text, and a required one carries no asterisk.
 */
const OptionalMark = ({ required, readOnly }: OptionalMarkProps) => {
  const i18n = useOptionalI18n();
  if (required || readOnly) return null;
  return <span className="text-(--muted)">{i18n?.t('common.optional') ?? '(optional)'}</span>;
};

export default OptionalMark;
