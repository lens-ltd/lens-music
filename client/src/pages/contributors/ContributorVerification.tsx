import {
  getStatusLabelKey,
  getStatusTone,
  StatusTone,
} from '@/constants/status.constants';
import { useI18n } from '@/i18n/i18n';

const DOT_FILL: Record<StatusTone, string> = {
  neutral: 'bg-(--status-neutral)',
  pending: 'bg-(--status-pending)',
  info: 'bg-(--status-info)',
  success: 'bg-(--status-success)',
  danger: 'bg-(--status-danger)',
};

/** Verification in a table row: a small coloured dot and a word, not a pill. */
const ContributorVerification = ({ status }: { status?: string }) => {
  const { t } = useI18n();
  if (!status) return <span className="text-(--muted)">—</span>;

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap type-body text-(--ink)">
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${DOT_FILL[getStatusTone(status)]}`}
      />
      {t(getStatusLabelKey(status))}
    </span>
  );
};

export default ContributorVerification;
