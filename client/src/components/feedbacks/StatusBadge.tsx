import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
  capitalizeString,
  getStatusTone,
  getStatusToneClassName,
  StatusTone,
} from '@/utils/strings.helper';
import { useI18n } from '@/i18n/i18n';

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
  const statusKey = status ? `status.${status.toLowerCase()}` : '';
  const translated = statusKey ? t(statusKey) : '';
  return (
    <span className={cn(getStatusToneClassName(tone ?? getStatusTone(status)), className)}>
      {children ?? (translated === statusKey ? capitalizeString(status) : translated)}
    </span>
  );
};

export default StatusBadge;
