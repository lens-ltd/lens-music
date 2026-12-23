export enum WorkspaceType {
  ARTIST = 'ARTIST',
  LABEL = 'LABEL',
}

export enum WorkspaceRole {
  OWNER = 'OWNER',
  EDITOR = 'EDITOR',
  VIEWER = 'VIEWER',
}

export type WorkspaceAction = 'VIEW' | 'EDIT' | 'MANAGE';

/**
 * What each workspace role may do with the workspace's records. It narrows
 * what a user's permissions already allow and never adds to it: editing a
 * release takes UPDATE_RELEASE and EDIT in the workspace that owns it.
 */
export const WORKSPACE_ROLE_ACTIONS: Record<WorkspaceRole, readonly WorkspaceAction[]> = {
  [WorkspaceRole.OWNER]: ['VIEW', 'EDIT', 'MANAGE'],
  [WorkspaceRole.EDITOR]: ['VIEW', 'EDIT'],
  [WorkspaceRole.VIEWER]: ['VIEW'],
};

/** What earnings can be paid out in. */
export const PAYOUT_CURRENCIES = ['RWF', 'USD', 'EUR', 'GBP', 'KES', 'UGX', 'TZS'] as const;

/** The request header that names the workspace a list or a new record is for. */
export const WORKSPACE_HEADER = 'x-workspace-id';
