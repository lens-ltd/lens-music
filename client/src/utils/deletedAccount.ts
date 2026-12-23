/** The address a deleted account is left with. It names nobody and receives nothing. */
export const isDeletedAddress = (email: string): boolean => email.endsWith('@deleted.invalid');

export const payeeName = (email: string, t: (key: string) => string): string =>
  isDeletedAddress(email) ? t('account.deletedName') : email;
