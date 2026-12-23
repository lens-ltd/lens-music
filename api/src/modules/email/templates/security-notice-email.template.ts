import { CONTACT_EMAIL } from '../../../constants/contact.constants';
import { renderEmailLayout } from './shared';

export type SecurityEvent = 
  | 'PASSWORD_CHANGED'
  | 'EMAIL_CHANGED'
  | 'SESSION_REUSED'
  | 'MFA_ON'
  | 'MFA_OFF'
  | 'MFA_RESET';

const RESET = `If it was not you, reset your password now, then write to ${CONTACT_EMAIL}.`;

const WORDS: Record<SecurityEvent, { subject: string; body: string[]; canReset: boolean }> = {
  PASSWORD_CHANGED: {
    subject: 'Your Lens Music password was changed',
    body: ['Every device that was signed in to your account has been signed out.', `If it was you, there is nothing to do. ${RESET}`],
    canReset: true,
  },
  EMAIL_CHANGED: {
    subject: 'The email of your Lens Music account was changed',
    body: [
      'This address no longer signs in to the account.',
      // A reset link would go to the new address, so it cannot help here.
      `If it was you, there is nothing to do. If it was not you, write to ${CONTACT_EMAIL} from this address.`,
    ],
    canReset: false,
  },
  MFA_ON: {
    subject: 'Two-step sign-in is on for your Lens Music account',
    body: ['Signing in now needs your password and a code from your authenticator app.', `If it was you, there is nothing to do. ${RESET}`],
    canReset: true,
  },
  MFA_OFF: {
    subject: 'Two-step sign-in is off for your Lens Music account',
    body: ['Signing in now needs your password only.', `If it was you, there is nothing to do. ${RESET}`],
    canReset: true,
  },
  MFA_RESET: {
    subject: 'Lens Music removed two-step sign-in from your account',
    body: [
      'Someone on our team did this, usually because the owner lost their phone. Every device has been signed out, and your old codes no longer work.',
      `If you did not ask for it, reset your password now, then write to ${CONTACT_EMAIL}.`,
    ],
    canReset: true,
  },
  SESSION_REUSED: {
    subject: 'We signed you out of Lens Music on one device',
    body: [
      'A sign-in that had already been replaced was used again. Someone may have copied it from your browser, so we ended that session.',
      'Sign in again to carry on. If you do not know why this happened, reset your password too.',
    ],
    canReset: true,
  },
};

export const securityNoticeSubject = (event: SecurityEvent): string => WORDS[event].subject;

export const renderSecurityNoticeEmail = ({
  event,
  at,
  device,
  logoUrl,
  appUrl,
}: {
  event: SecurityEvent;
  at: Date;
  /** The browser it was done with, as it describes itself. */
  device?: string | null;
  logoUrl?: string;
  appUrl: string;
}) => {
  const { subject, body, canReset } = WORDS[event];
  const when = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Africa/Kigali',
  }).format(at);
  return renderEmailLayout({
    preview: subject,
    eyebrow: 'Account security',
    title: subject,
    body: [`This happened on ${when}, Kigali time.${device ? ` Browser: ${device}` : ''}`, ...body],
    ctaLabel: canReset ? 'Reset password' : 'Open Lens Music',
    ctaUrl: canReset ? `${appUrl}/auth/forgot-password` : appUrl,
    footer: 'We send this email whenever the security of an account changes.',
    logoUrl,
    appUrl,
  });
};
