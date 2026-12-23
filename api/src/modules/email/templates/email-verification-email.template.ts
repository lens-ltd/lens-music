import { renderEmailLayout } from './shared';

export const renderEmailVerificationEmail = ({
  name,
  verifyUrl,
  expiresInHours,
  logoUrl,
  appUrl,
}: {
  name: string;
  verifyUrl: string;
  expiresInHours: number;
  logoUrl?: string;
  appUrl?: string;
}) =>
  renderEmailLayout({
    preview: 'Confirm your email address to submit releases.',
    eyebrow: 'Confirm your email',
    title: `Confirm your email, ${name}`,
    body: [
      'Confirm this address so we know where to reach you about your releases.',
      'You can draft releases straight away. Submitting one for review needs a confirmed address.',
      `This link works for ${expiresInHours} hours.`,
    ],
    ctaLabel: 'Confirm email',
    ctaUrl: verifyUrl,
    footer: 'If you did not create a Lens Music account, you can ignore this email.',
    logoUrl,
    appUrl,
  });
