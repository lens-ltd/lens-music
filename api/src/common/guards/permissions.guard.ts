import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_PERMISSION_KEY, PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../../modules/security/security-events.service';
import { UUID } from '../../types/common.types';
import { PERMISSIONS } from '../../constants/permission.constants';

/** The same refusal to the same person is written down once in this time. */
const ONCE_IN_MINUTES = 10;

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly events: SecurityEventsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const all = this.reflector.getAllAndOverride<PERMISSIONS[]>(PERMISSIONS_KEY, targets);
    const any = this.reflector.getAllAndOverride<PERMISSIONS[]>(ANY_PERMISSION_KEY, targets);

    if (!all?.length && !any?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { id?: UUID; permissions?: string[] } | undefined;
    const held = new Set(user?.permissions ?? []);

    // Permissions decide, and nothing else: no role has a way around this.
    const holdsAll = (all ?? []).every((permission) => held.has(permission));
    const holdsAny = !any?.length || any.some((permission) => held.has(permission));
    if (!holdsAll || !holdsAny) {
      await this.events.record(
        {
          kind: SecurityEventKind.PERMISSION_REFUSED,
          actorId: user?.id,
          ip: request.ip,
          // The pattern, not the address: an address can hold an id or a token.
          details: { method: request.method, route: request.route?.path },
        },
        ONCE_IN_MINUTES,
      );
      throw new ForbiddenException('Permission denied');
    }

    return true;
  }
}
