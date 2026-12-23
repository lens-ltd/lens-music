import type { AuditChangeRow, AuditChanges } from '@/types/models/auditLog.types';

/** Record types the filter offers, in the order they are listed. */
export const AUDIT_ENTITY_TYPES = [
  'user',
  'role',
  'release',
  'delivery',
  'partner',
  'invitation',
  'contributor',
  'verification',
  'workspace',
] as const;

/** `setUserRoles` becomes "Set user roles". Words in capitals are kept as written. */
export const humanizeIdentifier = (identifier: string): string => {
  const words = identifier
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase(),
    );
  if (words.length === 0) return '';
  const [first, ...rest] = words;
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(' ');
};

/** A readable label for an action stored as `area.handler`. */
export const describeAuditAction = (action: string | null | undefined): string => {
  if (!action) return '';
  const handler = action.slice(action.lastIndexOf('.') + 1) || action;
  return humanizeIdentifier(handler) || action;
};

const sameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The keys whose value differs between the two snapshots, or that only one side has. */
export const diffAuditChanges = (
  changes: AuditChanges | null | undefined,
): AuditChangeRow[] => {
  if (!changes) return [];
  const before = changes.before ?? {};
  const after = changes.after ?? {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  return keys
    .filter((key) => !sameValue(before[key], after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }));
};

/** A snapshot value as text; null when there is nothing to show. */
export const formatAuditValue = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => formatAuditValue(item))
      .filter((item): item is string => item !== null);
    return parts.length > 0 ? parts.join(', ') : null;
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const RECORD_PATHS: Record<string, string> = {
  verification: '/contributors/verification',
  user: '/users',
  role: '/roles',
  release: '/releases',
  contributor: '/contributors',
  delivery: '/delivery',
};

/** Where the changed record can be opened, when it has a page. */
export const auditRecordPath = (
  entityType: string | null | undefined,
  entityId: string | null | undefined,
): string | null => {
  if (!entityType || !entityId || !RECORD_PATHS[entityType]) return null;
  return `${RECORD_PATHS[entityType]}/${entityId}`;
};

export const shortAuditId = (id: string): string =>
  id.length > 8 ? id.slice(0, 8) : id;
