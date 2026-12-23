import { PERMISSIONS } from './permission.constants';

const P = PERMISSIONS;

export const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';
/** The role a person gets when they sign up. */
export const DEFAULT_SIGNUP_ROLE = 'ARTIST';

export interface SystemRoleDefinition {
  name: string;
  description: string;
  /** `ALL` is every permission there is, including ones added later. */
  permissions: readonly PERMISSIONS[] | 'ALL';
}

/**
 * The roles Lens ships with (RBAC-6). Each is small, because a user can hold
 * several: a reviewer who also releases music holds Artist and Reviewer.
 *
 * These are data for the seed and nothing else. No code decides anything by a
 * role's name: access is the union of the permissions of a user's roles.
 * System roles cannot be renamed or deleted, and the seed keeps their
 * permissions as written here.
 */
export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = [
  {
    name: 'ARTIST',
    description: 'Releases music: own releases, tracks, lyrics, contributors and labels.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.CREATE_RELEASE, P.READ_RELEASE, P.UPDATE_RELEASE, P.DELETE_RELEASE,
      P.ASSIGN_RELEASE_STORE, P.REQUEST_TAKEDOWN,
      P.CREATE_TRACK, P.READ_TRACK, P.UPDATE_TRACK, P.DELETE_TRACK,
      P.CREATE_LYRICS, P.READ_LYRICS, P.UPDATE_LYRICS, P.DELETE_LYRICS, P.SYNC_LYRICS,
      P.CREATE_CONTRIBUTOR, P.READ_CONTRIBUTOR, P.UPDATE_CONTRIBUTOR, P.DELETE_CONTRIBUTOR,
      P.READ_LABEL, P.MANAGE_LABEL,
      P.READ_STORE, P.READ_GENRE,
      P.READ_EARNINGS,
    ],
  },
  {
    name: 'REVIEWER',
    description: 'Reviews submitted releases and approves or rejects them.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.READ_RELEASE, P.REVIEW_RELEASE, P.APPROVE_RELEASE, P.REJECT_RELEASE,
      P.READ_TRACK, P.READ_LYRICS, P.READ_LABEL,
      P.READ_CONTRIBUTOR, P.READ_ALL_CONTRIBUTORS,
      P.READ_STORE, P.READ_GENRE, P.READ_DELIVERY,
    ],
  },
  {
    name: 'VERIFIER',
    description: 'Decides contributor verification requests.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.READ_CONTRIBUTOR, P.READ_ALL_CONTRIBUTORS, P.VERIFY_CONTRIBUTOR,
    ],
  },
  {
    name: 'OPERATIONS',
    description: 'Delivery, partners, stores, genres and takedown approval, across every release.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.READ_RELEASE, P.MANAGE_ALL_RELEASES,
      P.READ_TRACK, P.READ_LYRICS, P.READ_LABEL,
      P.READ_CONTRIBUTOR, P.READ_ALL_CONTRIBUTORS, P.ASSIGN_CONTRIBUTOR_MANAGER,
      P.READ_DELIVERY, P.MANAGE_DELIVERY, P.MANAGE_PARTNERS, P.MANAGE_DEALS, P.APPROVE_TAKEDOWN,
      P.READ_STORE, P.UPDATE_STORE,
      P.CREATE_GENRE, P.READ_GENRE, P.UPDATE_GENRE, P.DELETE_GENRE,
    ],
  },
  {
    name: 'FINANCE',
    description: 'Reports, earnings and payouts.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.READ_RELEASE,
      P.READ_REPORTS, P.IMPORT_REPORTS, P.READ_EARNINGS, P.MANAGE_PAYOUTS,
    ],
  },
  {
    name: 'USER_ADMIN',
    description: 'Users and invitations, and giving roles to users.',
    permissions: [
      P.UPDATE_OWN_PROFILE,
      P.CREATE_USER, P.READ_USER, P.UPDATE_USER, P.DELETE_USER,
      P.CREATE_INVITATION, P.READ_INVITATION, P.APPROVE_INVITATION, P.REVOKE_INVITATION,
      P.READ_ROLE, P.ASSIGN_ROLE, P.READ_AUDIT_LOG,
    ],
  },
  {
    name: 'ROLE_ADMIN',
    description: 'Creates and edits roles and their permissions.',
    permissions: [P.UPDATE_OWN_PROFILE, P.READ_USER, P.READ_ROLE, P.MANAGE_ROLE, P.READ_AUDIT_LOG],
  },
  {
    name: SUPER_ADMIN_ROLE,
    description: 'Holds every permission.',
    permissions: 'ALL',
  },
];

export const SYSTEM_ROLE_NAMES: readonly string[] = SYSTEM_ROLES.map((role) => role.name);
