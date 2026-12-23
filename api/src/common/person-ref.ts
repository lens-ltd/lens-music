import type { User } from '../entities/user.entity';

/** Another account as records show it: who it is, and nothing more about them. */
export interface PersonRef {
  id: string;
  name: string;
  /** Only where the reader works with accounts, such as in review. */
  email?: string;
}

export const personRef = (user: User | null | undefined, options: { withEmail?: boolean } = {}): PersonRef | null =>
  user ? { id: user.id, name: user.name, ...(options.withEmail ? { email: user.email } : {}) } : null;

/** A record as it is sent: `createdBy` becomes a reference. Queries that load it must end here. */
export const withCreator = <T extends { createdBy?: User | null }>(
  record: T,
  options: { withEmail?: boolean } = {},
): Omit<T, 'createdBy'> & { createdBy: PersonRef | null } =>
  Object.assign(record, { createdBy: personRef(record.createdBy, options) }) as never;
