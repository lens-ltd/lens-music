import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '../../constants/user.constants';
import { WORKSPACE_HEADER } from '../../constants/workspace.constants';
import { AccessTokenClaims } from '../../constants/token.constants';
import { BEFORE_PASSWORD_CHANGE_KEY } from '../decorators/permissions.decorator';
import { PermissionResolver } from '../../modules/access/permission-resolver.service';

/**
 * Checks the token and attaches who the user is and what they may do now.
 * The token only says who, and in which session (RBAC-2, SEC-6): permissions
 * and open sessions are read from the database, so a role change, a sign-out or
 * a deactivation does not wait for the token to expire.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly resolver: PermissionResolver,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers?.authorization as string | undefined;
    const token = authHeader?.split(' ')[1];

    if (!token) {
      throw new UnauthorizedException('Unauthorized');
    }

    let claims: Partial<AccessTokenClaims>;
    try {
      claims = this.jwtService.verify<Partial<AccessTokenClaims>>(token);
    } catch {
      throw new UnauthorizedException('Unauthorized');
    }

    const { sub, sid } = claims;
    const access = sub && sid ? await this.resolver.resolveSession(sub, sid) : null;
    if (!access || access.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Unauthorized');
    }

    if (
      access.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(BEFORE_PASSWORD_CHANGE_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      throw new ForbiddenException({
        message: 'Choose a new password first',
        code: 'password.change_required',
      });
    }

    const named = request.headers?.[WORKSPACE_HEADER] as string | undefined;
    request.user = {
      id: access.id,
      email: access.email,
      sessionId: sid,
      permissions: access.permissions,
      workspaces: access.workspaces.map(({ id, role }) => ({ id, role })),
      // Only named here. Whether they belong to it is checked where it is used,
      // so someone removed from a team can still load their session.
      workspaceId: named || access.workspaces.find((workspace) => workspace.isPersonal)?.id,
    };
    return true;
  }
}
