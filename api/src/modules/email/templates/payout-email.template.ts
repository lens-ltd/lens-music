import { renderEmailLayout } from './shared';

const WORDS: Record<string, { title: string; body: string }> = {
  PAID: { title: 'Your payout was sent', body: 'We sent the money you asked for. How long it takes to arrive depends on your bank.' },
  DECLINED: { title: 'Your payout was declined', body: 'Nothing left your balance.' },
  FAILED: { title: 'Your payout did not arrive', body: 'The money is back in your balance.' },
};

/** Says nothing about amounts: email is not private. */
export const renderPayoutEmail = ({
  status,
  reason,
  earningsUrl,
  logoUrl,
  appUrl,
}: {
  status: string;
  reason: string | null;
  earningsUrl: string;
  logoUrl?: string;
  appUrl?: string;
}) => {
  const { title, body } = WORDS[status];
  return renderEmailLayout({
    preview: title,
    eyebrow: 'Payout',
    title,
    body: reason ? [body, `Reason: ${reason}`] : [body],
    ctaLabel: 'Open Earnings',
    ctaUrl: earningsUrl,
    footer: 'If you did not ask for a payout, change your password and write to us.',
    logoUrl,
    appUrl,
  });
};

export const payoutSubject = (status: string): string => WORDS[status].title;
