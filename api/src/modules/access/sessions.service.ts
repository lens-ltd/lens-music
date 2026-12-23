import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { Brackets, EntityManager, IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { Session, SessionEndReason } from '../../entities/session.entity';
import { UUID } from '../../types/common.types';
import { AuditService } from '../audit/audit.service';
import { SecurityNoticesService } from '../email/security-notices.service';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { PermissionResolver } from './permission-resolver.service';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A session ends after this long without use. */
export const SESSION_MS = 30 * DAY_MS;
/** How long the token before the current one still works: two tabs can refresh at the same moment. */
const GRACE_MS = 10_000;
/** Ended sessions are kept this long, to answer "when was this signed out, and why". */
const KEEP_ENDED_MS = 30 * DAY_MS;

export interface SessionClient {
  ip?: string;
  userAgent?: string;
}

export interface OpenSession {
  id: UUID;
  userId: UUID;
  /** `<session id>.<secret>`, for the cookie. Only the browser holds it. */
  refreshToken: string;
}

const hashOf = (secret: string): string => createHash('sha256').update(secret).digest('hex');

const same = (left: string | null, right: string): boolean =>
  Boolean(left) && left!.length === right.length && timingSafeEqual(Buffer.from(left as string), Buffer.from(right));

/**
 * The secret that replaces another. It follows from the one before, so tabs
 * that refresh together are all given the same one, and an answer that never
 * arrived can be asked for again. Without the server's key it cannot be told
 * from a random one.
 */
const secretAfter = (sessionId: UUID, secret: string): string => {
  const key = createHmac('sha256', process.env.JWT_SECRET as string).update('refresh-token').digest();
  return createHmac('sha256', key).update(`${sessionId}.${secret}`).digest('base64url');
};

const readToken = (token?: string): { id: UUID; secret: string } | null => {
  const [, id, secret] = /^([0-9a-f-]{36})\.([\w-]{43})$/.exec(token ?? '') ?? [];
  return id ? { id: id as UUID, secret } : null;
};

/** Opens, renews and ends sessions (SEC-6). */
@Injectable()
export class SessionsService implements OnModuleInit {
  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly resolver: PermissionResolver,
    private readonly audit: AuditService,
    private readonly notices: SecurityNoticesService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    private readonly events: SecurityEventsService,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring('auth.forget-sessions', '10 3 * * *', () => this.removeOld());
  }

  private describe({ ip, userAgent }: SessionClient) {
    return { ip: ip?.slice(0, 64) ?? null, userAgent: userAgent?.slice(0, 255) ?? null };
  }

  async open(userId: UUID, client: SessionClient): Promise<OpenSession> {
    const id = randomUUID() as UUID;
    const secret = randomBytes(32).toString('base64url');
    const now = Date.now();
    await this.sessions.insert({
      id,
      userId,
      tokenHash: hashOf(secret),
      lastUsedAt: new Date(now),
      expiresAt: new Date(now + SESSION_MS),
      ...this.describe(client),
    });
    this.resolver.invalidateUser(userId);
    return { id, userId, refreshToken: `${id}.${secret}` };
  }

  /** Exchanges a refresh token for the next one, or null when it opens nothing. */
  async renew(token: string | undefined, client: SessionClient): Promise<OpenSession | null> {
    const given = readToken(token);
    if (!given) return null;

    const { session, reused } = await this.sessions.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Session);
      // Locked, so tabs that refresh together take turns.
      const found = await repository
        .createQueryBuilder('session')
        .addSelect(['session.tokenHash', 'session.previousTokenHash'])
        .where({ id: given.id, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) })
        .setLock('pessimistic_write')
        .getOne();
      if (!found) return { session: null, reused: false };

      const now = Date.now();
      const presented = hashOf(given.secret);
      if (same(found.tokenHash, presented)) {
        await repository.update(found.id, {
          tokenHash: hashOf(secretAfter(found.id, given.secret)),
          previousTokenHash: presented,
          rotatedAt: new Date(now),
          lastUsedAt: new Date(now),
          expiresAt: new Date(now + SESSION_MS),
          ...this.describe(client),
        });
        return { session: found, reused: false };
      }
      const isRecent = found.rotatedAt !== null && now - found.rotatedAt.getTime() < GRACE_MS;
      if (isRecent && same(found.previousTokenHash, presented)) return { session: found, reused: false };

      await repository.update(found.id, { revokedAt: new Date(now), revokedReason: SessionEndReason.TOKEN_REUSED });
      return { session: found, reused: true };
    });
    if (!session) return null;

    if (reused) {
      this.resolver.invalidateUser(session.userId);
      const email = (await this.resolver.resolve(session.userId))?.email;
      await this.notices.send(email, 'SESSION_REUSED', client.userAgent);
      await this.events.record({ kind: SecurityEventKind.SESSION_REUSED, subjectId: session.userId, ip: client.ip });
      await this.audit.record({
        actorId: session.userId,
        actorEmail: email ?? null,
        action: 'auth.refreshTokenReused',
        method: 'POST',
        route: 'auth/refresh',
        entityType: 'session',
        entityId: session.id,
        changes: null,
        params: null,
        ip: client.ip?.slice(0, 64) ?? null,
      });
      return null;
    }
    return {
      id: session.id,
      userId: session.userId,
      refreshToken: `${session.id}.${secretAfter(session.id, given.secret)}`,
    };
  }

  /** Signs out the browser that holds this token. One that opens nothing is left alone. */
  async signOut(token: string | undefined): Promise<void> {
    const given = readToken(token);
    if (!given) return;
    const presented = hashOf(given.secret);
    const session = await this.sessions
      .createQueryBuilder('session')
      .where({ id: given.id, revokedAt: IsNull() })
      .andWhere(
        new Brackets((either) =>
          either.where({ tokenHash: presented }).orWhere({ previousTokenHash: presented }),
        ),
      )
      .getOne();
    if (session) await this.end(session.userId, session.id, SessionEndReason.SIGNED_OUT);
  }

  /** Ends one session of this person. False when they have no such session. */
  async end(userId: UUID, id: UUID, reason: SessionEndReason): Promise<boolean> {
    const { affected } = await this.sessions.update(
      { id, userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      { revokedAt: new Date(), revokedReason: reason },
    );
    this.resolver.invalidateUser(userId);
    return Boolean(affected);
  }

  /**
   * Ends every session of this person, or every one but `except`. Inside a
   * transaction, call `PermissionResolver.invalidateUser` once it is stored.
   */
  async endAll(
    userId: UUID,
    reason: SessionEndReason,
    { except, manager }: { except?: UUID; manager?: EntityManager } = {},
  ): Promise<void> {
    await (manager?.getRepository(Session) ?? this.sessions).update(
      { userId, revokedAt: IsNull(), ...(except ? { id: Not(except) } : {}) },
      { revokedAt: new Date(), revokedReason: reason },
    );
    this.resolver.invalidateUser(userId);
  }

  /** Where this person is signed in: the session asking, then the others, last used first. */
  async list(userId: UUID, currentId?: UUID) {
    const sessions = await this.sessions.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { lastUsedAt: 'DESC' },
    });
    return sessions
      .sort((left, right) => Number(right.id === currentId) - Number(left.id === currentId))
      .map(({ id, createdAt, lastUsedAt, userAgent, ip }) => ({
      id, createdAt, lastUsedAt, userAgent, ip, isCurrent: id === currentId,
    }));
  }

  async removeOld(): Promise<void> {
    const before = LessThan(new Date(Date.now() - KEEP_ENDED_MS));
    await this.sessions.delete({ expiresAt: before });
    await this.sessions.delete({ revokedAt: before });
  }
}
