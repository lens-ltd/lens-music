/** Days between asking for an account to be deleted and its deletion (ACCT-6). */
export const DELETION_WAIT_DAYS = 14;

/** What a deleted account is called wherever its name used to be. */
export const DELETED_ACCOUNT_NAME = 'Deleted account';

/** `.invalid` can never receive email. */
const DELETED_DOMAIN = '@deleted.invalid';

export const deletedAddress = (userId: string): string => `deleted-${userId}${DELETED_DOMAIN}`;
export const isDeletedAddress = (email: string): boolean => email.toLowerCase().endsWith(DELETED_DOMAIN);
