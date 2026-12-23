import { renderAccountExistsEmail } from './account-exists-email.template';
import { renderContributorVerificationEmail } from './contributor-verification-email.template';
import { renderEmailVerificationEmail } from './email-verification-email.template';
import { renderInvitationEmail } from './invitation-email.template';
import { renderPasswordResetEmail } from './password-reset-email.template';
import { renderReleaseReviewEmail } from './release-review-email.template';
import { renderEmailLayout } from './shared';
import { renderSecurityNoticeEmail } from './security-notice-email.template';
import { renderPayoutEmail } from './payout-email.template';
import { renderSplitAnswerEmail, renderSplitRequestEmail } from './split-email.template';
import { renderWelcomeEmail } from './welcome-email.template';

const TEXT = '<a href="https://other.test">x</a>';
const URL = 'https://music.lens.rw/a?b=1&c=2';

describe('email templates', () => {
  it.each([
    ['welcome', renderWelcomeEmail({ name: TEXT, dashboardUrl: URL })],
    ['confirmation', renderEmailVerificationEmail({ name: TEXT, verifyUrl: URL, expiresInHours: 48 })],
    ['account exists', renderAccountExistsEmail({ signInUrl: URL, resetUrl: URL })],
    ['invitation', renderInvitationEmail({ invitationUrl: URL, expiresInDays: 7 })],
    ['reset', renderPasswordResetEmail({ resetUrl: URL, expiresInMinutes: 60 })],
    ...['PAID', 'DECLINED', 'FAILED'].map((status) => [`payout ${status}`, renderPayoutEmail({ status, reason: TEXT, earningsUrl: URL })]),
    ['split request', renderSplitRequestEmail({ trackTitle: TEXT, workspaceName: TEXT, basisPoints: 2550, splitsUrl: URL })],
    ['split answer', renderSplitAnswerEmail({ trackTitle: TEXT, declinedBy: TEXT, trackUrl: URL })],
    ...(['APPROVED', 'REJECTED'] as const).map((outcome) => [
      `release ${outcome}`,
      renderReleaseReviewEmail({ releaseTitle: TEXT, outcome, reviewNotes: TEXT, releaseUrl: URL }),
    ]),
    ...(['VERIFIED', 'REJECTED', 'NEEDS_INFO'] as const).map((outcome) => [
      `contributor ${outcome}`,
      renderContributorVerificationEmail({ contributorName: TEXT, outcome, notes: TEXT, contributorUrl: URL }),
    ]),
  ])('shows text as text in the %s email', (_name, html) => {
    expect(html).not.toContain('<a href="https://other.test"');
    expect(html).toContain('href="https://music.lens.rw/a?b=1&amp;c=2"');
  });

  it.each(['PASSWORD_CHANGED', 'EMAIL_CHANGED', 'SESSION_REUSED', 'MFA_ON', 'MFA_OFF', 'MFA_RESET'] as const)('says when and with what in the %s notice', (event) => {
    const html = renderSecurityNoticeEmail({ event, at: new Date('2026-12-23T22:30:00Z'), device: TEXT, appUrl: 'https://music.lens.rw' });
    expect(html).toContain('24 December 2026 at 00:30, Kigali time');
    expect(html).not.toContain('<a href="https://other.test"');
    expect(html.includes('/auth/forgot-password')).toBe(event !== 'EMAIL_CHANGED');
  });

  it('escapes every text field of the layout', () => {
    const html = renderEmailLayout({
      preview: TEXT, eyebrow: TEXT, title: TEXT, body: [TEXT, TEXT], ctaLabel: TEXT, ctaUrl: URL, footer: TEXT, appUrl: URL,
    });
    expect(html).not.toContain(TEXT);
    // The title is used twice.
    expect(html.split('&lt;a href=&quot;https://other.test&quot;&gt;x&lt;/a&gt;')).toHaveLength(9);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'not a url'])('refuses %s as a link', (ctaUrl) => {
    expect(() =>
      renderEmailLayout({ preview: '', eyebrow: '', title: '', body: [], ctaLabel: '', ctaUrl, footer: '' }),
    ).toThrow('http');
  });
});
