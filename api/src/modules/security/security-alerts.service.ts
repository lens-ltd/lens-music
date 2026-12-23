import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UserStatus } from '../../constants/user.constants';
import { EmailService } from '../email/email.service';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { SecurityAlertRule } from '../email/templates/security-alert-email.template';

const ALERT_EMAIL_JOB = 'security.alert-email';
const QUIET_MINUTES = 60;
const KEEP_MONTHS = 12;

interface AlertEmail {
  to: string;
  rule: SecurityAlertRule;
  count: number;
}

/**
 * Each query looks at events after `$1`, when the rule last sent an email, so
 * nothing is reported twice. It returns the number the email names, or no row.
 */
const RULES: Record<SecurityAlertRule, string> = {
  LOCKOUTS: `SELECT count(*)::int AS "count" FROM "security_events"
    WHERE "kind" = 'LOCKOUT' AND "created_at" > greatest($1, now() - interval '15 minutes') HAVING count(*) >= 10`,
  ONE_ADDRESS: `SELECT count(DISTINCT "email_hash")::int AS "count" FROM "security_events"
    WHERE "kind" = 'FAILED_SIGN_IN' AND "ip" IS NOT NULL AND "created_at" > greatest($1, now() - interval '1 hour')
    GROUP BY "ip" HAVING count(DISTINCT "email_hash") >= 10 ORDER BY 1 DESC LIMIT 1`,
  // A longer look back: a grant made during the quiet hour is reported after it.
  PRIVILEGED_ROLE: `SELECT count(*)::int AS "count" FROM "security_events"
    WHERE "kind" = 'ROLE_CHANGED' AND ("details"->>'privileged')::boolean AND "created_at" > greatest($1, now() - interval '1 day')
    HAVING count(*) >= 1`,
  // Songs opened one by one, and every file of a downloaded package.
  MASTERS: `SELECT (count(DISTINCT "details"->>'audioFileId') + coalesce(sum(("details"->>'files')::int), 0))::int AS "count" FROM "security_events"
    WHERE "kind" = 'MASTER_OPENED' AND "created_at" > greatest($1, now() - interval '1 hour')
    GROUP BY "actor_id" HAVING count(DISTINCT "details"->>'audioFileId') + coalesce(sum(("details"->>'files')::int), 0) >= 50 ORDER BY 1 DESC LIMIT 1`,
};

/** Looks for patterns every 5 minutes and emails whoever may read the audit log (SEC-24). */
@Injectable()
export class SecurityAlertsService implements OnModuleInit {
  private readonly logger = new Logger(SecurityAlertsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly email: EmailService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring('security.check', '*/5 * * * *', () => this.check());
    this.queue.registerRecurring('security.forget-events', '10 3 * * *', () => this.removeOld());
    this.queue.register<AlertEmail>(ALERT_EMAIL_JOB, (alert) => this.email.sendSecurityAlertEmail(alert));
  }

  async check(): Promise<void> {
    for (const rule of Object.keys(RULES) as SecurityAlertRule[]) {
      const [last] = await this.dataSource.query(`SELECT "sent_at" AS "sentAt" FROM "security_alerts" WHERE "rule" = $1`, [rule]);
      const [found] = await this.dataSource.query(RULES[rule], [last?.sentAt ?? new Date(0)]);
      if (found && (await this.claim(rule))) await this.tell(rule, found.count);
    }
  }

  /** One statement, so of two processes only one sends. */
  private async claim(rule: SecurityAlertRule): Promise<boolean> {
    const claimed: unknown[] = await this.dataSource.query(
      `INSERT INTO "security_alerts" AS a ("rule", "sent_at") VALUES ($1, now())
       ON CONFLICT ("rule") DO UPDATE SET "sent_at" = now() WHERE a."sent_at" <= now() - make_interval(mins => $2)
       RETURNING "rule"`,
      [rule, QUIET_MINUTES],
    );
    return claimed.length > 0;
  }

  private async tell(rule: SecurityAlertRule, count: number): Promise<void> {
    this.logger.warn(`Security alert ${rule}: ${count}`);
    const readers: Array<{ email: string }> = await this.dataSource.query(
      `SELECT DISTINCT u."email" FROM "user" u
         JOIN "user_roles" ur ON ur."user_id" = u."id"
         JOIN "role_permissions" rp ON rp."role_id" = ur."role_id"
         JOIN "permissions" p ON p."id" = rp."permission_id"
        WHERE p."name" = $1 AND u."status" = $2 AND u."email" IS NOT NULL`,
      [PERMISSIONS.READ_AUDIT_LOG, UserStatus.ACTIVE],
    );
    for (const { email } of readers) {
      await this.queue.enqueue<AlertEmail>(ALERT_EMAIL_JOB, { to: email, rule, count });
    }
  }

  async removeOld(): Promise<void> {
    await this.dataSource.query(`DELETE FROM "security_events" WHERE "created_at" < now() - make_interval(months => $1)`, [KEEP_MONTHS]);
  }
}
