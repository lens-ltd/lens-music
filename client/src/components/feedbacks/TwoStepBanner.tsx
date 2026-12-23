import { LuShieldCheck } from 'react-icons/lu';
import { useLocation } from 'react-router-dom';
import Button from '@/components/inputs/Button';
import { useI18n } from '@/i18n/i18n';
import { useAppSelector } from '@/state/hooks';
import { formatDate } from '@/utils/strings.helper';

const SECURITY = '/settings/security';

/** Tells someone whose role needs two-step sign-in until when it can wait. */
const TwoStepBanner = () => {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const dueAt = useAppSelector((state) => state.auth.user?.mfa?.dueAt);

  if (!dueAt || pathname === SECURITY) return null;

  return (
    <aside
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-(--line) bg-(--signal-soft) px-4 py-2 sm:px-6"
    >
      <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 type-body text-(--ink)">
        <LuShieldCheck className="mt-0.5 size-4 shrink-0 text-(--signal)" aria-hidden="true" />
        {t('twoStep.banner', { date: formatDate(dueAt, 'D MMM YYYY') })}
      </p>
      <Button size="sm" route={SECURITY} className="shrink-0">
        {t('twoStep.setup.start')}
      </Button>
    </aside>
  );
};

export default TwoStepBanner;
