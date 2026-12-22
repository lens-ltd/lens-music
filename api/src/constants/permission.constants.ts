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
  CREATE_ROLE = 'CREATE_ROLE',
  READ_ROLE = 'READ_ROLE',
  UPDATE_ROLE = 'UPDATE_ROLE',
  DELETE_ROLE = 'DELETE_ROLE',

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

  // DDEX permissions
  GENERATE_DDEX = 'GENERATE_DDEX',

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
}
