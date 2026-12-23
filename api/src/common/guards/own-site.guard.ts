import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { corsOrigins } from '../../config/http.config';

/**
 * For the endpoints that act on a cookie. A browser sends the cookie whoever
 * asks, but always says which site is asking. Every other endpoint needs the
 * bearer header, which another site cannot add.
 */
@Injectable()
export class OwnSiteGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { origin } = context.switchToHttp().getRequest<Request>().headers;
    if (origin && corsOrigins().includes(origin)) return true;
    throw new ForbiddenException({ message: 'Not allowed from this site', code: 'origin.refused' });
  }
}
