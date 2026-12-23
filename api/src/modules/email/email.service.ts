import { isDeletedAddress } from '../../constants/account.constants';
import { CONTACT_EMAIL } from '../../constants/contact.constants';
import { renderEmailVerificationEmail } from './templates/email-verification-email.template';
import { Injectable } from '@nestjs/common';
import { renderAccountExistsEmail } from './templates/account-exists-email.template';
import { renderInvitationEmail } from './templates/invitation-email.template';
import { renderSecurityNoticeEmail, SecurityEvent, securityNoticeSubject } from './templates/security-notice-email.template';
import { renderSecurityAlertEmail, SecurityAlertRule, securityAlertSubject } from './templates/security-alert-email.template';
import { renderWelcomeEmail } from './templates/welcome-email.template';
import { renderPasswordResetEmail } from './templates/password-reset-email.template';
import { payoutSubject, renderPayoutEmail } from './templates/payout-email.template';
import { renderSplitAnswerEmail, renderSplitRequestEmail } from './templates/split-email.template';
import {
  renderReleaseReviewEmail,
  ReleaseReviewOutcome,
} from './templates/release-review-email.template';
import {
  renderContributorVerificationEmail,
  ContributorVerificationOutcome,
} from './templates/contributor-verification-email.template';

@Injectable()
export class EmailService {
  private readonly apiKey = process.env.RESEND_API_KEY;
  private readonly fromEmail = process.env.RESEND_FROM_EMAIL;

  private get appUrl(): string {
    return process.env.APP_URL || 'http://localhost:5173';
  }

  private get logoUrl(): string {
    return process.env.LOGO_URL || `${this.appUrl}/logo.webp`;
  }

  private async sendEmail({
    to,
    subject,
    html,
  }: {
    to: string;
    subject: string;
    html: string;
  }) {
    if (isDeletedAddress(to)) return;
    if (!this.apiKey || !this.fromEmail) {
      throw new Error('Resend configuration is missing');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.fromEmail,
        to: [to],
        reply_to: CONTACT_EMAIL,
        // Titles and names can reach the subject; a header has no line breaks.
        subject: subject.replace(/\p{Cc}+/gu, ' '),
        html,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Resend request failed: ${response.status} ${errorText}`);
    }
  }

  async sendWelcomeEmail({
    to,
    name,
  }: {
    to: string;
    name: string;
  }) {
    return this.sendEmail({
      to,
      subject: 'Welcome to Lens Music',
      html: renderWelcomeEmail({
        name,
        dashboardUrl: `${this.appUrl}/dashboard`,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  async sendEmailVerificationEmail({
    to,
    name,
    verifyUrl,
    expiresInHours,
  }: {
    to: string;
    name: string;
    verifyUrl: string;
    expiresInHours: number;
  }) {
    return this.sendEmail({
      to,
      subject: 'Confirm your email for Lens Music',
      html: renderEmailVerificationEmail({
        name,
        verifyUrl,
        expiresInHours,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  /** To someone who signed up with an address that already has an account. */
  async sendAccountExistsEmail({ to }: { to: string }) {
    return this.sendEmail({
      to,
      subject: 'You already have a Lens Music account',
      html: renderAccountExistsEmail({
        signInUrl: `${this.appUrl}/auth/login`,
        resetUrl: `${this.appUrl}/auth/forgot-password`,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  async sendSecurityNoticeEmail({ to, ...notice }: { to: string; event: SecurityEvent; at: Date; device: string | null }) {
    return this.sendEmail({
      to,
      subject: securityNoticeSubject(notice.event),
      html: renderSecurityNoticeEmail({ ...notice, logoUrl: this.logoUrl, appUrl: this.appUrl }),
    });
  }

  async sendSecurityAlertEmail({ to, rule, count }: { to: string; rule: SecurityAlertRule; count: number }) {
    return this.sendEmail({
      to,
      subject: securityAlertSubject(rule),
      html: renderSecurityAlertEmail({ rule, count, logoUrl: this.logoUrl, appUrl: this.appUrl }),
    });
  }

  async sendInvitationEmail({
    to,
    invitationUrl,
    expiresInDays,
  }: {
    to: string;
    invitationUrl: string;
    expiresInDays: number;
  }) {
    return this.sendEmail({
      to,
      subject: 'Your Lens Music invitation',
      html: renderInvitationEmail({
        invitationUrl,
        expiresInDays,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  async sendPasswordResetEmail({
    to,
    resetUrl,
    expiresInMinutes,
  }: {
    to: string;
    resetUrl: string;
    expiresInMinutes: number;
  }) {
    return this.sendEmail({
      to,
      subject: 'Reset your Lens Music password',
      html: renderPasswordResetEmail({
        resetUrl,
        expiresInMinutes,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  async sendPayoutEmail({ to, ...payout }: { to: string; status: string; reason: string | null }) {
    return this.sendEmail({
      to,
      subject: payoutSubject(payout.status),
      html: renderPayoutEmail({ ...payout, earningsUrl: `${this.appUrl}/earnings`, logoUrl: this.logoUrl, appUrl: this.appUrl }),
    });
  }

  async sendSplitRequestEmail({ to, ...split }: { to: string; trackTitle: string; workspaceName: string; basisPoints: number }) {
    return this.sendEmail({
      to,
      subject: `Royalty split for "${split.trackTitle}"`,
      html: renderSplitRequestEmail({ ...split, splitsUrl: `${this.appUrl}/splits`, logoUrl: this.logoUrl, appUrl: this.appUrl }),
    });
  }

  async sendSplitAnswerEmail({ to, trackUrl, ...answer }: { to: string; trackTitle: string; declinedBy: string | null; trackUrl: string }) {
    return this.sendEmail({
      to,
      subject: `Your split for "${answer.trackTitle}" was ${answer.declinedBy ? 'declined' : 'accepted'}`,
      html: renderSplitAnswerEmail({ ...answer, trackUrl: `${this.appUrl}${trackUrl}`, logoUrl: this.logoUrl, appUrl: this.appUrl }),
    });
  }

  async sendReleaseReviewEmail({
    to,
    releaseTitle,
    outcome,
    reviewNotes,
    releaseId,
  }: {
    to: string;
    releaseTitle: string;
    outcome: ReleaseReviewOutcome;
    reviewNotes?: string;
    releaseId: string;
  }) {
    return this.sendEmail({
      to,
      subject:
        outcome === 'APPROVED'
          ? `Your release "${releaseTitle}" was approved`
          : `Changes requested on "${releaseTitle}"`,
      html: renderReleaseReviewEmail({
        releaseTitle,
        outcome,
        reviewNotes,
        releaseUrl: `${this.appUrl}/releases/${releaseId}/wizard`,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }

  async sendContributorVerificationEmail({
    to,
    contributorName,
    outcome,
    notes,
    contributorId,
  }: {
    to: string;
    contributorName: string;
    outcome: ContributorVerificationOutcome;
    notes?: string;
    contributorId: string;
  }) {
    return this.sendEmail({
      to,
      subject:
        outcome === 'VERIFIED'
          ? `Contributor "${contributorName}" was verified`
          : outcome === 'NEEDS_INFO'
            ? `More is needed to verify "${contributorName}"`
            : `Contributor "${contributorName}" was not verified`,
      html: renderContributorVerificationEmail({
        contributorName,
        outcome,
        notes,
        contributorUrl: `${this.appUrl}/contributors/${contributorId}`,
        logoUrl: this.logoUrl,
        appUrl: this.appUrl,
      }),
    });
  }
}
