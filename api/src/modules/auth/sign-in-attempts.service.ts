import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { LessThan, Repository } from 'typeorm';
import { AuthAttempt, AuthAttemptOutcome } from '../../entities/auth-attempt.entity';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';

const WINDOW_MINUTES = 15;
/** Failures in the window before tries are held back, and before they are refused. */
const FREE_FAILURES = 5;
const MAX_FAILURES = 10;
const MAX_WAIT_MS = 8000;
const KEEP_DAYS = 30;

export interface SignInAttempt {
  id: string;
  refused: boolean;
  emailHash: string;
  ip?: string;
}

/**
 * Slows down, then stops, guesses at one account's password, wherever they
 * come from (SEC-18). An address without an account is counted the same way,
 * so nothing here says which ones exist. It never locks for good: the count
 * looks back 15 minutes, and a password reset starts it again.
 */
@Injectable()
export class SignInAttemptsService implements OnModuleInit {
  constructor(
    @InjectRepository(AuthAttempt) private readonly attempts: Repository<AuthAttempt>,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    private readonly events: SecurityEventsService,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring('auth.forget-attempts', '0 3 * * *', () => this.removeOld());
  }

  private hash(email: string): string {
    return createHash('sha256').update(email).digest('hex');
  }

  /**
   * Counts a try before the password is looked at, as a failure until it turns
   * out otherwise, so many at once cannot slip under the limit together.
   */
  async begin(email: string, ip?: string): Promise<SignInAttempt> {
    const emailHash = this.hash(email);
    const { id } = await this.attempts.save(
      this.attempts.create({ emailHash, ip: ip?.slice(0, 64) ?? null, outcome: AuthAttemptOutcome.FAILED }),
    );
    const [{ failures }]: Array<{ failures: number }> = await this.attempts.query(
      `SELECT count(*)::int AS "failures" FROM "auth_attempts"
       WHERE "email_hash" = $1 AND "outcome" = 'FAILED'
         AND "created_at" > now() - make_interval(mins => $2)
         AND "created_at" > coalesce((SELECT max("created_at") FROM "auth_attempts"
               WHERE "email_hash" = $1 AND "outcome" IN ('SUCCEEDED', 'CLEARED')), '-infinity')`,
      [emailHash, WINDOW_MINUTES],
    );
    if (failures > MAX_FAILURES) {
      // Not counted as a failure, or trying again would make the pause longer.
      await this.attempts.update(id, { outcome: AuthAttemptOutcome.REFUSED });
      return { id, refused: true, emailHash, ip };
    }
    if (failures > FREE_FAILURES) {
      await this.pause(Math.min(1000 * 2 ** (failures - FREE_FAILURES - 1), MAX_WAIT_MS));
    }
    return { id, refused: false, emailHash, ip };
  }

  /** Tells the security log. A lock is written once, however often it is tried. */
  async failed({ refused, emailHash, ip }: SignInAttempt): Promise<void> {
    if (refused) await this.events.record({ kind: SecurityEventKind.LOCKOUT, emailHash, ip }, WINDOW_MINUTES);
    else await this.events.record({ kind: SecurityEventKind.FAILED_SIGN_IN, emailHash, ip });
  }

  async succeeded(id: string): Promise<void> {
    await this.attempts.update(id, { outcome: AuthAttemptOutcome.SUCCEEDED });
  }

  /** The owner of the address opened a link sent to it. */
  async clear(email: string): Promise<void> {
    await this.attempts.insert({ emailHash: this.hash(email), ip: null, outcome: AuthAttemptOutcome.CLEARED });
  }

  async removeOld(): Promise<void> {
    await this.attempts.delete({ createdAt: LessThan(new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000)) });
  }

  protected pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
