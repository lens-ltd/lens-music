import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { capitalizeString } from '@/utils/strings.helper';
import {
  getStatusLabelKey,
  getStatusTone,
  getStatusToneClassName,
  StatusTone,
} from '@/constants/status.constants';
import { useI18n } from '@/i18n/i18n';

/**
 * A status as a solid pill with white text. The label and the colour both come
 * from the status; a table cell holds one pill and nothing else.
 */
interface StatusBadgeProps {
  /** Backend status, e.g. `APPROVED`. Picks the tone and the default label. */
  status?: string;
  /** Overrides the tone derived from `status`. */
  tone?: StatusTone;
  children?: ReactNode;
  className?: string;
}

const StatusBadge = ({ status, tone, children, className }: StatusBadgeProps) => {
  const { t } = useI18n();
  const statusKey = getStatusLabelKey(status);
  const translated = statusKey ? t(statusKey) : '';
  return (
    <span className={cn(getStatusToneClassName(tone ?? getStatusTone(status)), className)}>
      {children ?? (translated === statusKey ? capitalizeString(status) : translated)}
    </span>
  );
};

export default StatusBadge;
