import { renderEmailLayout } from './shared';

const percent = (basisPoints: number): string => `${basisPoints / 100}%`;

export const renderSplitRequestEmail = ({
  trackTitle,
  workspaceName,
  basisPoints,
  splitsUrl,
  logoUrl,
  appUrl,
}: {
  trackTitle: string;
  workspaceName: string;
  basisPoints: number;
  splitsUrl: string;
  logoUrl?: string;
  appUrl?: string;
}) =>
  renderEmailLayout({
    preview: `${workspaceName} asks you to agree to a split.`,
    eyebrow: 'Royalty split',
    title: basisPoints ? `A share of "${trackTitle}"` : `A change to your share of "${trackTitle}"`,
    body: [
      basisPoints
        ? `${workspaceName} offers you ${percent(basisPoints)} of what the track "${trackTitle}" earns, after Lens Music’s share.`
        : `${workspaceName} asks you to agree that you no longer get a share of the track "${trackTitle}".`,
      'Nothing changes until everyone in the split has accepted.',
      'Sign in with this email address to accept or decline. If you have no account yet, create one with this address.',
    ],
    ctaLabel: 'See the split',
    ctaUrl: splitsUrl,
    footer: 'If you do not know this artist or label, you can ignore this email.',
    logoUrl,
    appUrl,
  });

export const renderSplitAnswerEmail = ({
  trackTitle,
  declinedBy,
  trackUrl,
  logoUrl,
  appUrl,
}: {
  trackTitle: string;
  declinedBy: string | null;
  trackUrl: string;
  logoUrl?: string;
  appUrl?: string;
}) =>
  renderEmailLayout({
    preview: declinedBy ? 'Your split was declined.' : 'Everyone accepted your split.',
    eyebrow: 'Royalty split',
    title: declinedBy ? 'Split declined' : 'Split accepted',
    body: declinedBy
      ? [`${declinedBy} declined the split of "${trackTitle}". Nothing has changed.`, 'You can talk to them and send a new one.']
      : [`Everyone accepted the split of "${trackTitle}". It applies to sales from the day you chose.`],
    ctaLabel: 'Open the track',
    ctaUrl: trackUrl,
    footer: 'You get this email because you sent the split.',
    logoUrl,
    appUrl,
  });
