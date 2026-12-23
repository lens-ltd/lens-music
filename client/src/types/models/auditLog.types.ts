/** A value held in a before or after snapshot. */
export type AuditSnapshot = Record<string, unknown>;

export interface AuditChanges {
  before: AuditSnapshot | null;
  after: AuditSnapshot | null;
}

/** One recorded change, as the audit log list returns it. */
export interface AuditLog {
  id: string;
  createdAt: string;
  actorId: string | null;
  actorEmail: string | null;
  /** The actor's current name; null when the account no longer exists. */
  actorName: string | null;
  /** What was done, as `area.handler`. */
  action: string;
  method: string;
  route: string;
  entityType: string | null;
  entityId: string | null;
  changes: AuditChanges | null;
  params: Record<string, string> | null;
  ip: string | null;
}

export interface AuditLogFilters {
  actorId?: string;
  entityType?: string;
  entityId?: string;
  action?: string;
  from?: string;
  to?: string;
}

export interface AuditChangeRow {
  key: string;
  before: unknown;
  after: unknown;
}
