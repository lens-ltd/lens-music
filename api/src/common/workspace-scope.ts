import { ForbiddenException } from '@nestjs/common';
import {
  WORKSPACE_ROLE_ACTIONS,
  WorkspaceAction,
} from '../constants/workspace.constants';
import { UUID } from '../types/common.types';
import { AuthUser } from './decorators/current-user.decorator';

/** Whether the user's role in a workspace includes an action. Not a member: no. */
export const canInWorkspace = (
  user: AuthUser | undefined,
  workspaceId: UUID | null | undefined,
  action: WorkspaceAction,
): boolean => {
  if (!workspaceId) return false;
  const membership = user?.workspaces?.find((item) => item.id === workspaceId);
  return Boolean(membership && WORKSPACE_ROLE_ACTIONS[membership.role].includes(action));
};

/**
 * The workspace this request is about: the one its header names, or the
 * user's own. A header naming a workspace they are not in is refused here, so
 * a list never falls back to showing something else.
 */
export const activeWorkspaceId = (user: AuthUser, action: WorkspaceAction = 'VIEW'): UUID => {
  if (!user.workspaceId || !canInWorkspace(user, user.workspaceId, 'VIEW')) {
    throw new ForbiddenException('You are not a member of this workspace');
  }
  if (!canInWorkspace(user, user.workspaceId, action)) {
    throw new ForbiddenException('Your role in this workspace does not allow this');
  }
  return user.workspaceId;
};
