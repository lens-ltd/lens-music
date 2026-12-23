import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { EmailService } from './email.service';
import { SecurityEvent } from './templates/security-notice-email.template';

const SECURITY_NOTICE_JOB = 'auth.security-notice';

interface SecurityNotice {
  to: string;
  event: SecurityEvent;
  at: string;
  device: string | null;
}

/** Tells the owner of an account that something about its security changed (ACCT-3). */
@Injectable()
export class SecurityNoticesService implements OnModuleInit {
  constructor(
    private readonly email: EmailService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.register<SecurityNotice>(SECURITY_NOTICE_JOB, ({ at, ...notice }) =>
      this.email.sendSecurityNoticeEmail({ ...notice, at: new Date(at) }),
    );
  }

  /** Call once the change is stored. The queue sends it, and tries again if that fails. */
  async send(to: string | null | undefined, event: SecurityEvent, userAgent?: string): Promise<void> {
    if (!to) return;
    await this.queue.enqueue<SecurityNotice>(SECURITY_NOTICE_JOB, {
      to,
      event,
      at: new Date().toISOString(),
      device: userAgent?.slice(0, 255) ?? null,
    });
  }
}
