import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '../../constants/user.constants';
import { WORKSPACE_HEADER } from '../../constants/workspace.constants';
import { PermissionResolver } from '../../modules/access/permission-resolver.service';

/**
 * Checks the token and attaches who the user is and what they may do now.
 * The token only says who (RBAC-2): permissions are read from the database on
 * each request, so a role change or a deactivation does not wait for the token
 * to expire. Permissions an older token still carries are ignored.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly resolver: PermissionResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers?.authorization as string | undefined;
    const token = authHeader?.split(' ')[1];

    if (!token) {
      throw new UnauthorizedException('Unauthorized');
    }

    let userId: string | undefined;
    try {
      userId = this.jwtService.verify<{ id?: string }>(token)?.id;
    } catch {
      throw new UnauthorizedException('Unauthorized');
    }

    const access = userId ? await this.resolver.resolve(userId) : null;
    if (!access || access.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Unauthorized');
    }

    const named = request.headers?.[WORKSPACE_HEADER] as string | undefined;
    request.user = {
      id: access.id,
      email: access.email,
      permissions: access.permissions,
      workspaces: access.workspaces.map(({ id, role }) => ({ id, role })),
      // Only named here. Whether they belong to it is checked where it is used,
      // so someone removed from a team can still load their session.
      workspaceId: named || access.workspaces.find((workspace) => workspace.isPersonal)?.id,
    };
    return true;
  }
}
