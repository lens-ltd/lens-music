import { renderEmailLayout } from './shared';

export type ContributorVerificationOutcome = 'VERIFIED' | 'REJECTED' | 'NEEDS_INFO';

export const renderContributorVerificationEmail = ({
  contributorName,
  outcome,
  notes,
  contributorUrl,
  logoUrl,
  appUrl,
}: {
  contributorName: string;
  outcome: ContributorVerificationOutcome;
  notes?: string;
  contributorUrl: string;
  logoUrl?: string;
  appUrl?: string;
}) => {
  const isVerified = outcome === 'VERIFIED';

  const needsInfo = outcome === 'NEEDS_INFO';

  const body = needsInfo
    ? [
        `The reviewer needs more before "${contributorName}" can be verified.`,
        notes ? `Reviewer note: ${notes}` : 'Open the contributor to see what is missing.',
        'Add what is asked for and request verification again.',
      ]
    : isVerified
    ? [
        `The contributor profile "${contributorName}" has been verified.`,
        'Verified contributors are eligible to appear on releases delivered to stores.',
      ]
    : [
        `The contributor profile "${contributorName}" could not be verified at this time.`,
        notes
          ? `Reviewer note: ${notes}`
          : 'Please review the contributor details and request verification again once updated.',
      ];

  return renderEmailLayout({
    preview: needsInfo
      ? `More is needed to verify "${contributorName}".`
      : isVerified
        ? `"${contributorName}" was verified.`
        : `"${contributorName}" was not verified.`,
    eyebrow: 'Contributor verification',
    title: needsInfo
      ? 'More information needed'
      : isVerified
        ? 'Contributor verified'
        : 'Verification not approved',
    body,
    ctaLabel: 'View contributor',
    ctaUrl: contributorUrl,
    footer: 'Choose which of these emails you get in Lens Music, under Settings, Notifications.',
    logoUrl,
    appUrl,
  });
};
