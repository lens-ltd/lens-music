import { renderEmailLayout } from './shared';

export type SecurityAlertRule = 'LOCKOUTS' | 'ONE_ADDRESS' | 'PRIVILEGED_ROLE' | 'MASTERS';

const WORDS: Record<SecurityAlertRule, { subject: string; body: (count: number) => string[] }> = {
  LOCKOUTS: {
    subject: 'Many Lens Music accounts were locked',
    body: (count) => [
      `${count} accounts were locked in the last 15 minutes, after too many wrong passwords. Someone may be guessing passwords.`,
      'The accounts open again by themselves after 15 minutes.',
    ],
  },
  ONE_ADDRESS: {
    subject: 'One address tried many Lens Music accounts',
    body: (count) => [
      `One IP address failed to sign in to ${count} different accounts within an hour. It may be trying passwords stolen from another site.`,
      'Block the address at the host if it goes on.',
    ],
  },
  PRIVILEGED_ROLE: {
    subject: 'Someone was given more access to Lens Music',
    body: (count) => [
      count === 1 ? 'A role with staff access was given to a user, or a role was given staff access.' : `Staff access was given ${count} times.`,
      'If you did not expect this, open the user and take the role away.',
    ],
  },
  MASTERS: {
    subject: 'One account opened many audio files',
    body: (count) => [
      `One Lens Music account opened ${count} different audio files within an hour.`,
      'If nobody on the team is reviewing that many, deactivate the account while you find out why.',
    ],
  },
};

export const securityAlertSubject = (rule: SecurityAlertRule): string => WORDS[rule].subject;

export const renderSecurityAlertEmail = ({
  rule,
  count,
  logoUrl,
  appUrl,
}: {
  rule: SecurityAlertRule;
  count: number;
  logoUrl?: string;
  appUrl: string;
}) =>
  renderEmailLayout({
    preview: WORDS[rule].subject,
    eyebrow: 'Security alert',
    title: WORDS[rule].subject,
    body: WORDS[rule].body(count),
    ctaLabel: 'See the events',
    ctaUrl: `${appUrl}/audit-log?tab=security`,
    footer: 'You get this because you can read the audit log. Each kind of alert is sent at most once an hour.',
    logoUrl,
    appUrl,
  });
