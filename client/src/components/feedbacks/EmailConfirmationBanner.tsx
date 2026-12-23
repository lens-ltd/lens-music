import { LuMail } from 'react-icons/lu';
import Button from '@/components/inputs/Button';
import { useEmailConfirmation } from '@/hooks/auth/useEmailConfirmation';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';

interface EmailConfirmationBannerProps {
  /** `banner` runs across the top of the app; `inline` is a note inside a page. */
  variant?: 'banner' | 'inline';
  className?: string;
}

/**
 * Tells a user whose email is not confirmed what that stops them doing, with
 * a button to send the link again. Renders nothing once the address is
 * confirmed.
 */
const EmailConfirmationBanner = ({ variant = 'banner', className }: EmailConfirmationBannerProps) => {
  const { t } = useI18n();
  const { needsConfirmation, email, resend, isSending } = useEmailConfirmation();

  if (!needsConfirmation) return null;

  return (
    <aside
      role="status"
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 bg-(--signal-soft) px-4 py-2',
        variant === 'banner' ? 'border-b border-(--line) sm:px-6' : 'rounded-md py-3',
        className,
      )}
    >
      <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 type-body text-(--ink)">
        <LuMail className="mt-0.5 size-4 shrink-0 text-(--signal)" aria-hidden="true" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t(variant === 'banner' ? 'emailConfirmation.banner' : 'emailConfirmation.wizardNotice', {
            email,
          })}
        </span>
      </p>
      <Button size="sm" isLoading={isSending} onClick={() => void resend()} className="shrink-0">
        {t('emailConfirmation.sendAgain')}
      </Button>
    </aside>
  );
};

export default EmailConfirmationBanner;
