import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, IsNull, Not, Repository } from 'typeorm';
import { MfaRecoveryCode } from '../../entities/mfa-recovery-code.entity';
import { UserMfa } from '../../entities/user-mfa.entity';
import { User } from '../../entities/user.entity';
import { comparePasswords } from '../../helpers/encryptions.helper';
import { ConflictError, NotFoundError, ValidationError } from '../../helpers/errors.helper';
import { keyedHash, open, readEncryptionKey, seal } from '../../helpers/secret-box.helper';
import { stepOfCode, toBase32, totpAddress } from '../../helpers/totp.helper';
import { UUID } from '../../types/common.types';
import { PermissionResolver } from '../access/permission-resolver.service';
import { SecurityNoticesService } from '../email/security-notices.service';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { SignInAttemptsService } from './sign-in-attempts.service';

const RECOVERY_CODES = 10;

/** `k7mq2-x5rtd`: fifty random bits. */
const newRecoveryCode = (): string => {
  const letters = toBase32(randomBytes(10)).toLowerCase();
  return `${letters.slice(0, 5)}-${letters.slice(5, 10)}`;
};

const tidy = (code: string): string => code.replace(/[\s-]/g, '').toLowerCase();

/** Two-step sign-in with an authenticator app (SEC-12). */
@Injectable()
export class MfaService {
  constructor(
    @InjectRepository(UserMfa) private readonly mfa: Repository<UserMfa>,
    @InjectRepository(MfaRecoveryCode) private readonly recovery: Repository<MfaRecoveryCode>,
    private readonly dataSource: DataSource,
    private readonly resolver: PermissionResolver,
    private readonly attempts: SignInAttemptsService,
    private readonly notices: SecurityNoticesService,
    private readonly events: SecurityEventsService,
  ) {}

  isOn(userId: UUID): Promise<boolean> {
    return this.mfa.exist({ where: { userId, confirmedAt: Not(IsNull()) } });
  }

  async status(userId: UUID) {
    const [access, recoveryCodesLeft] = await Promise.all([
      this.resolver.resolve(userId),
      this.recovery.count({ where: { userId, usedAt: IsNull() } }),
    ]);
    return { ...access!.mfa, recoveryCodesLeft };
  }

  /** Their account, once they have typed its password again. */
  async assertPassword(userId: UUID, currentPassword: string): Promise<User> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where({ id: userId })
      .getOne();
    if (!user) throw new NotFoundError('User not found', 'AUTH SERVICE');
    if (!(await comparePasswords(currentPassword, user.password))) {
      throw new ValidationError('Current password is incorrect', 'AUTH SERVICE', 'password.incorrect');
    }
    return user;
  }

  /** A new key for an app. Nothing changes at sign-in until `confirm`. */
  async start(userId: UUID, currentPassword: string): Promise<{ key: string; address: string }> {
    if (!readEncryptionKey()) throw new ServiceUnavailableException('Two-step sign-in is not set up on this server');
    const user = await this.assertPassword(userId, currentPassword);
    if (await this.isOn(userId)) {
      throw new ConflictError('Two-step sign-in is already on', undefined, 'AUTH SERVICE');
    }
    const key = randomBytes(20);
    // Only ever replaces a key that no code has confirmed.
    await this.mfa.query(
      `INSERT INTO "user_mfa" ("user_id", "secret") VALUES ($1, $2)
       ON CONFLICT ("user_id") DO UPDATE SET "secret" = excluded."secret" WHERE "user_mfa"."confirmed_at" IS NULL`,
      [userId, seal(key, userId)],
    );
    return { key: toBase32(key), address: totpAddress(key, user.email as string) };
  }

  /** Turns it on once the app shows the right code. Returns the recovery codes, which are shown this once. */
  async confirm(userId: UUID, code: string, userAgent?: string): Promise<string[]> {
    const row = await this.withSecret(userId);
    if (!row || row.confirmedAt) throw new ValidationError('Start the setup again', 'AUTH SERVICE', 'mfa.notStarted');
    const step = stepOfCode(open(row.secret, userId), tidy(code));
    if (step === null) throw this.codeRefused();

    const codes = await this.dataSource.transaction(async (manager) => {
      const { affected } = await manager
        .getRepository(UserMfa)
        .update({ userId, confirmedAt: IsNull() }, { confirmedAt: new Date(), lastUsedStep: step });
      if (!affected) throw new ConflictError('Two-step sign-in is already on', undefined, 'AUTH SERVICE');
      return this.replaceRecoveryCodes(userId, manager);
    });
    await this.changed(userId, 'MFA_ON', userAgent);
    return codes;
  }

  async stop(userId: UUID, currentPassword: string, code: string, userAgent?: string): Promise<void> {
    await this.assertPassword(userId, currentPassword);
    if ((await this.resolver.resolve(userId))?.mfa.isRequired) {
      throw new ValidationError('Your role needs two-step sign-in', 'AUTH SERVICE', 'mfa.required');
    }
    await this.assertCode(userId, code);
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(UserMfa).delete({ userId });
      await manager.getRepository(MfaRecoveryCode).delete({ userId });
    });
    await this.changed(userId, 'MFA_OFF', userAgent);
  }

  /** New recovery codes. The old ones stop working. */
  async renewRecoveryCodes(userId: UUID, code: string): Promise<string[]> {
    await this.assertCode(userId, code);
    return this.dataSource.transaction((manager) => this.replaceRecoveryCodes(userId, manager));
  }

  /**
   * Accepts a code of the app or a recovery code, each once. Tries are limited
   * like passwords, on a count of their own: the right password must not start
   * it again.
   */
  async assertCode(userId: UUID, given: string, ip?: string): Promise<void> {
    const code = tidy(given);
    const attempt = await this.attempts.begin(`mfa:${userId}`, ip);
    if (attempt.refused || !(await this.spend(userId, code))) {
      await this.attempts.failed(attempt);
      throw this.codeRefused();
    }
    await this.attempts.succeeded(attempt.id);
  }

  private async spend(userId: UUID, code: string): Promise<boolean> {
    const row = await this.withSecret(userId);
    if (!row?.confirmedAt) return false;
    if (/^\d{6}$/.test(code)) {
      const step = stepOfCode(open(row.secret, userId), code);
      if (step === null) return false;
      // One statement, so of two requests with one code only the first counts.
      const { affected } = await this.mfa
        .createQueryBuilder()
        .update()
        .set({ lastUsedStep: step })
        .where('"user_id" = :userId AND ("last_used_step" IS NULL OR "last_used_step" < :step)', { userId, step })
        .execute();
      return Boolean(affected);
    }
    // Recovery codes have no 0 or 1, so those can only be a misread letter.
    const letters = code.replace(/0/g, 'o').replace(/1/g, 'l');
    const { affected } = await this.recovery.update(
      { userId, codeHash: keyedHash(letters), usedAt: IsNull() },
      { usedAt: new Date() },
    );
    return Boolean(affected);
  }

  private codeRefused(): ValidationError {
    return new ValidationError('That code is not right, or was already used', 'AUTH SERVICE', 'mfa.codeRefused');
  }

  private withSecret(userId: UUID): Promise<UserMfa | null> {
    return this.mfa.createQueryBuilder('mfa').addSelect('mfa.secret').where({ userId }).getOne();
  }

  private async replaceRecoveryCodes(userId: UUID, manager: EntityManager): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
    await manager.getRepository(MfaRecoveryCode).delete({ userId });
    await manager
      .getRepository(MfaRecoveryCode)
      .insert(codes.map((code) => ({ userId, codeHash: keyedHash(tidy(code)) })));
    return codes;
  }

  private async changed(userId: UUID, event: 'MFA_ON' | 'MFA_OFF', userAgent?: string): Promise<void> {
    this.resolver.invalidateUser(userId);
    await this.events.record({ kind: SecurityEventKind.MFA_CHANGED, actorId: userId, details: { change: event } });
    await this.notices.send((await this.resolver.resolve(userId))?.email, event, userAgent);
  }
}
