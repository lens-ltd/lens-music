import { SetMetadata } from '@nestjs/common';

export const AUDITED_KEY = 'audited';

export const NOT_AUDITED_KEY = 'notAudited';

/** For an endpoint that changes nothing but has to be a POST, to keep a secret out of its address. */
export const NotAudited = () => SetMetadata(NOT_AUDITED_KEY, true);

/** The things whose state is recorded before and after a change. */
export type AuditEntity =
  | 'user'
  | 'role'
  | 'release'
  | 'delivery'
  | 'partner'
  | 'report'
  | 'payout'
  | 'invitation'
  | 'contributor'
  | 'verification'
  | 'workspace';

export interface AuditedOptions {
  entity: AuditEntity;
  /** The route parameter that holds the id. Default `id`. Leave unset on a create: the id is read from the response. */
  idParam?: string;
}

/**
 * Marks an endpoint whose effect is recorded in full: the audit log keeps what
 * the thing looked like before and after. Every other change is still logged,
 * with who, what and when.
 */
export const Audited = (entity: AuditEntity, idParam = 'id') =>
  SetMetadata(AUDITED_KEY, { entity, idParam } satisfies AuditedOptions);
