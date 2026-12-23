// Combined Permissions Enum
export enum PERMISSIONS {
  // User permissions
  CREATE_USER = 'CREATE_USER',
  READ_USER = 'READ_USER',
  UPDATE_USER = 'UPDATE_USER',
  DELETE_USER = 'DELETE_USER',
  UPDATE_OWN_PROFILE = 'UPDATE_OWN_PROFILE',

  // Invitation permissions
  CREATE_INVITATION = 'CREATE_INVITATION',
  READ_INVITATION = 'READ_INVITATION',
  APPROVE_INVITATION = 'APPROVE_INVITATION',
  REVOKE_INVITATION = 'REVOKE_INVITATION',

  // Role permissions
  READ_ROLE = 'READ_ROLE',
  /** Create, edit and delete roles, and choose their permissions. */
  MANAGE_ROLE = 'MANAGE_ROLE',
  /** Give roles to users and take them away. */
  ASSIGN_ROLE = 'ASSIGN_ROLE',

  // Release permissions
  CREATE_RELEASE = 'CREATE_RELEASE',
  READ_RELEASE = 'READ_RELEASE',
  UPDATE_RELEASE = 'UPDATE_RELEASE',
  DELETE_RELEASE = 'DELETE_RELEASE',
  REVIEW_RELEASE = 'REVIEW_RELEASE',
  APPROVE_RELEASE = 'APPROVE_RELEASE',
  REJECT_RELEASE = 'REJECT_RELEASE',
  /** Administrative bypass for accessing releases owned by other users. */
  MANAGE_ALL_RELEASES = 'MANAGE_ALL_RELEASES',

  // Store permissions
  READ_STORE = 'READ_STORE',
  UPDATE_STORE = 'UPDATE_STORE',
  ASSIGN_RELEASE_STORE = 'ASSIGN_RELEASE_STORE',

  // Genre permissions
  CREATE_GENRE = 'CREATE_GENRE',
  READ_GENRE = 'READ_GENRE',
  UPDATE_GENRE = 'UPDATE_GENRE',
  DELETE_GENRE = 'DELETE_GENRE',

  // Contributor permissions
  CREATE_CONTRIBUTOR = 'CREATE_CONTRIBUTOR',
  READ_CONTRIBUTOR = 'READ_CONTRIBUTOR',
  UPDATE_CONTRIBUTOR = 'UPDATE_CONTRIBUTOR',
  DELETE_CONTRIBUTOR = 'DELETE_CONTRIBUTOR',
  VERIFY_CONTRIBUTOR = 'VERIFY_CONTRIBUTOR',
  /** See contributors beyond one's own. */
  READ_ALL_CONTRIBUTORS = 'READ_ALL_CONTRIBUTORS',
  /** Admin-only: assign users as managers of a specific contributor. */
  ASSIGN_CONTRIBUTOR_MANAGER = 'ASSIGN_CONTRIBUTOR_MANAGER',

  // Track permissions
  CREATE_TRACK = 'CREATE_TRACK',
  READ_TRACK = 'READ_TRACK',
  UPDATE_TRACK = 'UPDATE_TRACK',
  DELETE_TRACK = 'DELETE_TRACK',

  // Lyrics permissions
  CREATE_LYRICS = 'CREATE_LYRICS',
  READ_LYRICS = 'READ_LYRICS',
  UPDATE_LYRICS = 'UPDATE_LYRICS',
  DELETE_LYRICS = 'DELETE_LYRICS',
  SYNC_LYRICS = 'SYNC_LYRICS',

  // Label permissions
  READ_LABEL = 'READ_LABEL',
  MANAGE_LABEL = 'MANAGE_LABEL',

  // Delivery permissions
  /** See deliveries, their timeline and the partners. */
  READ_DELIVERY = 'READ_DELIVERY',
  /** Queue, retry, cancel and record the outcome of a delivery; download packages. */
  MANAGE_DELIVERY = 'MANAGE_DELIVERY',
  /** Change partners and which partner carries a store. */
  MANAGE_PARTNERS = 'MANAGE_PARTNERS',
  /** Write deals by hand in place of the generated ones. */
  MANAGE_DEALS = 'MANAGE_DEALS',
  /** Ask for one's own release to be taken down. */
  REQUEST_TAKEDOWN = 'REQUEST_TAKEDOWN',
  /** Approve or decline a takedown request. */
  APPROVE_TAKEDOWN = 'APPROVE_TAKEDOWN',

  // Reports and money (guard nothing until those features exist)
  READ_REPORTS = 'READ_REPORTS',
  IMPORT_REPORTS = 'IMPORT_REPORTS',
  READ_EARNINGS = 'READ_EARNINGS',
  MANAGE_PAYOUTS = 'MANAGE_PAYOUTS',

  // Audit
  READ_AUDIT_LOG = 'READ_AUDIT_LOG',
}

const P = PERMISSIONS;

/**
 * Permissions grouped the way the role editor shows them. Every permission
 * belongs to exactly one area; a test checks that none is left out.
 */
export const PERMISSION_AREAS: ReadonlyArray<{ area: string; permissions: readonly PERMISSIONS[] }> = [
  {
    area: 'RELEASES',
    permissions: [
      P.CREATE_RELEASE, P.READ_RELEASE, P.UPDATE_RELEASE, P.DELETE_RELEASE,
      P.MANAGE_ALL_RELEASES, P.ASSIGN_RELEASE_STORE, P.REQUEST_TAKEDOWN,
    ],
  },
  { area: 'TRACKS', permissions: [P.CREATE_TRACK, P.READ_TRACK, P.UPDATE_TRACK, P.DELETE_TRACK] },
  {
    area: 'LYRICS',
    permissions: [P.CREATE_LYRICS, P.READ_LYRICS, P.UPDATE_LYRICS, P.DELETE_LYRICS, P.SYNC_LYRICS],
  },
  {
    area: 'CONTRIBUTORS',
    permissions: [
      P.CREATE_CONTRIBUTOR, P.READ_CONTRIBUTOR, P.UPDATE_CONTRIBUTOR, P.DELETE_CONTRIBUTOR,
      P.READ_ALL_CONTRIBUTORS, P.ASSIGN_CONTRIBUTOR_MANAGER, P.VERIFY_CONTRIBUTOR,
    ],
  },
  { area: 'LABELS', permissions: [P.READ_LABEL, P.MANAGE_LABEL] },
  { area: 'REVIEW', permissions: [P.REVIEW_RELEASE, P.APPROVE_RELEASE, P.REJECT_RELEASE] },
  {
    area: 'DELIVERY',
    permissions: [
      P.READ_DELIVERY, P.MANAGE_DELIVERY, P.MANAGE_PARTNERS, P.MANAGE_DEALS, P.APPROVE_TAKEDOWN,
      P.READ_STORE, P.UPDATE_STORE,
    ],
  },
  { area: 'GENRES', permissions: [P.CREATE_GENRE, P.READ_GENRE, P.UPDATE_GENRE, P.DELETE_GENRE] },
  {
    area: 'MONEY',
    permissions: [P.READ_REPORTS, P.IMPORT_REPORTS, P.READ_EARNINGS, P.MANAGE_PAYOUTS],
  },
  {
    area: 'USERS',
    permissions: [
      P.CREATE_USER, P.READ_USER, P.UPDATE_USER, P.DELETE_USER, P.UPDATE_OWN_PROFILE,
      P.CREATE_INVITATION, P.READ_INVITATION, P.APPROVE_INVITATION, P.REVOKE_INVITATION,
    ],
  },
  { area: 'ROLES', permissions: [P.READ_ROLE, P.MANAGE_ROLE, P.ASSIGN_ROLE, P.READ_AUDIT_LOG] },
];

/**
 * What nobody should reach with a password alone (SEC-12): anyone holding one
 * of these has to use two-step sign-in.
 */
export const PRIVILEGED_PERMISSIONS: ReadonlySet<string> = new Set([
  P.ASSIGN_ROLE, P.MANAGE_ROLE, P.UPDATE_USER, P.APPROVE_RELEASE, P.VERIFY_CONTRIBUTOR,
  P.MANAGE_DELIVERY, P.MANAGE_PARTNERS, P.APPROVE_TAKEDOWN, P.MANAGE_PAYOUTS, P.READ_AUDIT_LOG,
]);

/** Permissions that existed once and were folded into another. */
export const RETIRED_PERMISSIONS: Readonly<Record<string, PERMISSIONS>> = {
  CREATE_ROLE: PERMISSIONS.MANAGE_ROLE,
  UPDATE_ROLE: PERMISSIONS.MANAGE_ROLE,
  DELETE_ROLE: PERMISSIONS.MANAGE_ROLE,
  GENERATE_DDEX: PERMISSIONS.MANAGE_DELIVERY,
};
