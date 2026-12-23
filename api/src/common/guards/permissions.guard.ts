import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_PERMISSION_KEY, PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const all = this.reflector.getAllAndOverride<PERMISSIONS[]>(PERMISSIONS_KEY, targets);
    const any = this.reflector.getAllAndOverride<PERMISSIONS[]>(ANY_PERMISSION_KEY, targets);

    if (!all?.length && !any?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { permissions?: string[] } | undefined;
    const held = new Set(user?.permissions ?? []);

    // Permissions decide, and nothing else: no role has a way around this.
    const holdsAll = (all ?? []).every((permission) => held.has(permission));
    const holdsAny = !any?.length || any.some((permission) => held.has(permission));
    if (!holdsAll || !holdsAny) {
      throw new ForbiddenException('Permission denied');
    }

    return true;
  }
}
