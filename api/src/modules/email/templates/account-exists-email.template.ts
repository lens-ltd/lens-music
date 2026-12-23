import { renderEmailLayout } from './shared';

export const renderAccountExistsEmail = ({
  signInUrl,
  resetUrl,
  logoUrl,
  appUrl,
}: {
  signInUrl: string;
  resetUrl: string;
  logoUrl?: string;
  appUrl?: string;
}) =>
  renderEmailLayout({
    preview: 'Someone tried to sign up with this address.',
    eyebrow: 'Account security',
    title: 'You already have an account',
    body: [
      'Someone tried to create a Lens Music account with this address. You already have one, so nothing has changed.',
      `If it was you, sign in with your usual password. If you have forgotten it, choose a new one at ${resetUrl}.`,
    ],
    ctaLabel: 'Sign in',
    ctaUrl: signInUrl,
    footer: 'If it was not you, you can ignore this email. Your password has not changed.',
    logoUrl,
    appUrl,
  });
