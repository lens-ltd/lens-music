import { describe, expect, it } from 'vitest';
import {
  auditRecordPath,
  describeAuditAction,
  diffAuditChanges,
  formatAuditValue,
} from './auditLog.helpers';

describe('describeAuditAction', () => {
  it('turns the handler name into sentence-case words', () => {
    expect(describeAuditAction('releases.approveRelease')).toBe('Approve release');
    expect(describeAuditAction('users.setUserRoles')).toBe('Set user roles');
    expect(describeAuditAction('auth.login')).toBe('Login');
  });

  it('keeps words written in capitals', () => {
    expect(describeAuditAction('partners.setDDEXParty')).toBe('Set DDEX party');
  });

  it('copes with an action that has no area, or none at all', () => {
    expect(describeAuditAction('decide')).toBe('Decide');
    expect(describeAuditAction('')).toBe('');
    expect(describeAuditAction(null)).toBe('');
  });
});

describe('diffAuditChanges', () => {
  it('returns nothing when the action records no changes', () => {
    expect(diffAuditChanges(null)).toEqual([]);
    expect(diffAuditChanges({ before: null, after: null })).toEqual([]);
  });

  it('keeps only the keys whose value differs', () => {
    expect(
      diffAuditChanges({
        before: { name: 'Editor', description: 'Edits', roles: ['a', 'b'], active: true },
        after: { name: 'Editor', description: 'Edits releases', roles: ['a', 'b'], active: false },
      }),
    ).toEqual([
      { key: 'description', before: 'Edits', after: 'Edits releases' },
      { key: 'active', before: true, after: false },
    ]);
  });

  it('compares arrays by their content', () => {
    expect(
      diffAuditChanges({ before: { roles: ['a'] }, after: { roles: ['a', 'b'] } }),
    ).toEqual([{ key: 'roles', before: ['a'], after: ['a', 'b'] }]);
  });

  it('includes keys that only one side has', () => {
    expect(
      diffAuditChanges({ before: { status: 'DRAFT' }, after: { reason: 'Late' } }),
    ).toEqual([
      { key: 'status', before: 'DRAFT', after: undefined },
      { key: 'reason', before: undefined, after: 'Late' },
    ]);
    expect(diffAuditChanges({ before: null, after: { name: 'New' } })).toEqual([
      { key: 'name', before: undefined, after: 'New' },
    ]);
  });

  it('treats a missing key and a null value as the same', () => {
    expect(diffAuditChanges({ before: { note: null }, after: {} })).toEqual([]);
  });
});

describe('formatAuditValue', () => {
  it('joins arrays and reports empty values as null', () => {
    expect(formatAuditValue(['a', 'b'])).toBe('a, b');
    expect(formatAuditValue([])).toBeNull();
    expect(formatAuditValue(null)).toBeNull();
    expect(formatAuditValue(undefined)).toBeNull();
    expect(formatAuditValue(false)).toBe('false');
    expect(formatAuditValue(3)).toBe('3');
  });
});

describe('auditRecordPath', () => {
  it('links only the record types that have a page', () => {
    expect(auditRecordPath('role', '1')).toBe('/roles/1');
    expect(auditRecordPath('delivery', '2')).toBe('/delivery/2');
    expect(auditRecordPath('partner', '3')).toBeNull();
    expect(auditRecordPath('user', null)).toBeNull();
  });
});
