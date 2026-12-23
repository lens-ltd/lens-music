import { describe, expect, it } from 'vitest';
import { permissionsInWorkspace } from './usePermissions';

const HELD = ['READ_RELEASE', 'CREATE_RELEASE', 'UPDATE_RELEASE', 'MANAGE_LABEL', 'READ_USER'];

describe('permissionsInWorkspace', () => {
  it('leaves an owner and an editor as they are', () => {
    expect(permissionsInWorkspace(HELD, 'OWNER')).toEqual(HELD);
    expect(permissionsInWorkspace(HELD, 'EDITOR')).toEqual(HELD);
    expect(permissionsInWorkspace(HELD, undefined)).toEqual(HELD);
  });

  it('takes creating and editing from a viewer, and nothing about administration', () => {
    expect(permissionsInWorkspace(HELD, 'VIEWER')).toEqual(['READ_RELEASE', 'READ_USER']);
  });

  it('lets someone who manages every release edit, but not create, as a viewer', () => {
    expect(permissionsInWorkspace([...HELD, 'MANAGE_ALL_RELEASES'], 'VIEWER')).toEqual([
      'READ_RELEASE', 'UPDATE_RELEASE', 'READ_USER', 'MANAGE_ALL_RELEASES',
    ]);
  });
});
