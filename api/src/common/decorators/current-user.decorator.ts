import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { WorkspaceRole } from '../../constants/workspace.constants';
import { UUID } from '../../types/common.types';

export interface AuthUser {
  id: UUID;
  email: string;
  /** The session this request was made with. */
  sessionId: UUID;
  /** Read from the database for this request; never from the token. */
  permissions?: string[];
  /** Every workspace the user is a member of, and their role there. */
  workspaces?: Array<{ id: UUID; role: WorkspaceRole }>;
  /** The workspace this request is about. Read it through `activeWorkspaceId`, which checks it. */
  workspaceId?: UUID;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  }
);
