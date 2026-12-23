export type WorkspaceType = 'ARTIST' | 'LABEL';
export const WORKSPACE_TYPES: WorkspaceType[] = ['ARTIST', 'LABEL'];

export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export const WORKSPACE_ROLES: WorkspaceRole[] = ['OWNER', 'EDITOR', 'VIEWER'];

/** A workspace the signed-in user is in, as `GET /auth/me` lists it. */
export interface WorkspaceSummary {
  id: string;
  name: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  /** The one workspace every user has and cannot leave. */
  isPersonal: boolean;
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  type: WorkspaceType;
  isPersonal: boolean;
  defaultLabel: { id: string; name: string } | null;
  payoutCurrency: string | null;
  createdAt: string;
}

export interface WorkspaceMember {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
  /** The person whose own workspace this is. */
  isWorkspacePerson: boolean;
}

export interface WorkspaceInvitation {
  id: string;
  email: string;
  role: WorkspaceRole;
  invitedAt: string;
}

export interface RosterArtist {
  id: string;
  name: string;
  displayName: string | null;
  type: string;
  verificationStatus: string;
  releaseCount: number;
  liveCount: number;
}

export type AddMemberOutcome = 'ADDED' | 'INVITED' | 'WAITING_FOR_EMAIL';
