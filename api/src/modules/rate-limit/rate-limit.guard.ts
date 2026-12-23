import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { createHash } from 'crypto';
import type { Request, Response } from 'express';
import { isIPv6 } from 'net';
import { AccessTokenClaims } from '../../constants/token.constants';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { RATE_LIMIT_KEY, RATE_LIMITS, RateLimitName } from './rate-limits';

/** A caller who keeps asking is written down once in this time. */
const ONCE_IN_MINUTES = 10;

/** One IPv6 customer holds a whole /64, so the last half of the address says nothing. */
export const ipBucket = (ip = 'unknown'): string => {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
};

/**
 * Refuses a caller who asks too often. It runs before the sign-in check, so it
 * also covers guesses at tokens. Counts are kept in memory: correct while the
 * API is one process, and they start again with it.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly counts: ThrottlerStorageService,
    private readonly events: SecurityEventsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // The other suites register dozens of users from one address.
    if (process.env.NODE_ENV === 'test' && process.env.E2E_RATE_LIMITS !== 'on') return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const extra = this.reflector.get<RateLimitName[] | undefined>(RATE_LIMIT_KEY, context.getHandler()) ?? [];

    let retryAfter = 0;
    let reached: RateLimitName | undefined;
    for (const name of ['all', ...extra] as RateLimitName[]) {
      const { limit, windowMs, by } = RATE_LIMITS[name];
      const caller = this.caller(request, by);
      const { isBlocked, timeToBlockExpire } = await this.counts.increment(
        `${name}:${caller}`, windowMs, limit, windowMs, name,
      );
      if (isBlocked) {
        retryAfter = Math.max(retryAfter, timeToBlockExpire, 1);
        reached = name;
      }
    }
    if (retryAfter === 0) return true;

    await this.events.record(
      { kind: SecurityEventKind.RATE_LIMITED, actorId: this.userId(request), ip: request.ip, details: { limit: reached } },
      ONCE_IN_MINUTES,
    );
    http.getResponse<Response>().setHeader('Retry-After', String(retryAfter));
    throw new HttpException(
      { message: 'Too many attempts. Please wait a little and try again.', code: 'rate.limited', retryAfter },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private caller(request: Request, by: 'ip' | 'user' | 'email'): string {
    const userId = by === 'ip' ? undefined : this.userId(request);
    if (by === 'email') {
      const email = (request.body as { email?: unknown } | undefined)?.email;
      const address = typeof email === 'string' ? email.trim().toLowerCase() : undefined;
      // Hashed, so the counts hold no address. Asking again while signed in names no address.
      if (address) return createHash('sha256').update(address).digest('hex');
    }
    return userId ? `user:${userId}` : `ip:${ipBucket(request.ip)}`;
  }

  /** The signature is checked, so nobody can count against someone else. */
  private userId(request: Request): string | undefined {
    const token = request.headers.authorization?.split(' ')[1];
    if (!token) return undefined;
    try {
      return this.jwt.verify<Partial<AccessTokenClaims>>(token).sub;
    } catch {
      return undefined;
    }
  }
}
