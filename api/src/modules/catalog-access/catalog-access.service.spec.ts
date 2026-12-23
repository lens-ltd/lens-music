import { ConflictException, ForbiddenException } from '@nestjs/common';
import { CatalogAccessService } from './catalog-access.service';
import { PERMISSIONS } from '../../constants/permission.constants';
import { WorkspaceRole } from '../../constants/workspace.constants';
import { ReleaseStatus } from '../../constants/release.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UUID } from '../../types/common.types';

const RELEASE_ID = 'release-1' as UUID;
const WORKSPACE_ID = 'workspace-1' as UUID;
const memberAs = (role: WorkspaceRole): AuthUser => ({
  id: role.toLowerCase() as UUID,
  email: `${role}@lens.test`, sessionId: 'session' as UUID,
  permissions: [],
  workspaces: [{ id: WORKSPACE_ID, role }],
  workspaceId: WORKSPACE_ID,
});
const OWNER = memberAs(WorkspaceRole.OWNER);
const STRANGER: AuthUser = { id: 'stranger' as UUID, email: 's@lens.test', sessionId: 'session' as UUID, permissions: [] };
const ADMIN: AuthUser = {
  id: 'admin' as UUID,
  email: 'admin@lens.test', sessionId: 'session' as UUID,
  permissions: [PERMISSIONS.MANAGE_ALL_RELEASES],
};

const setup = (status: ReleaseStatus) => {
  // Made by someone who has since left: who created it gives no access.
  const release = { id: RELEASE_ID, status, createdById: STRANGER.id, workspaceId: WORKSPACE_ID };
  const repo = { findOne: jest.fn().mockResolvedValue(release) };
  const service = new CatalogAccessService(
    repo as never,
    { findOne: jest.fn().mockResolvedValue({ id: 'track-1', releaseId: RELEASE_ID }) } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service };
};

const AFTER_REVIEW = [
  ReleaseStatus.APPROVED,
  ReleaseStatus.DELIVERING,
  ReleaseStatus.DELIVERED,
  ReleaseStatus.LIVE,
  ReleaseStatus.TAKEDOWN_REQUESTED,
  ReleaseStatus.TAKENDOWN,
];

describe('CatalogAccessService edit lock (LIFE-2)', () => {
  it.each([ReleaseStatus.DRAFT, ReleaseStatus.VALIDATED])('lets the owner edit a %s release', async (status) => {
    const { service } = setup(status);
    await expect(service.assertCanWriteRelease(RELEASE_ID, OWNER)).resolves.toMatchObject({ id: RELEASE_ID });
  });

  it.each([ReleaseStatus.REVIEW, ...AFTER_REVIEW])('answers 409 when the owner edits a %s release', async (status) => {
    const { service } = setup(status);
    await expect(service.assertCanWriteRelease(RELEASE_ID, OWNER)).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets a user who manages all releases edit one in review', async () => {
    const { service } = setup(ReleaseStatus.REVIEW);
    await expect(service.assertCanWriteRelease(RELEASE_ID, ADMIN)).resolves.toBeDefined();
  });

  it.each(AFTER_REVIEW)('locks a %s release even for a user who manages all releases', async (status) => {
    const { service } = setup(status);
    await expect(service.assertCanWriteRelease(RELEASE_ID, ADMIN)).rejects.toBeInstanceOf(ConflictException);
  });

  it('applies the lock to the tracks of a release', async () => {
    const { service } = setup(ReleaseStatus.REVIEW);
    await expect(service.assertCanWriteTrack('track-1' as UUID, OWNER)).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets an editor write and a viewer only read', async () => {
    const { service } = setup(ReleaseStatus.DRAFT);
    const viewer = memberAs(WorkspaceRole.VIEWER);
    await expect(service.assertCanWriteRelease(RELEASE_ID, memberAs(WorkspaceRole.EDITOR))).resolves.toBeDefined();
    await expect(service.assertCanReadRelease(RELEASE_ID, viewer)).resolves.toBeDefined();
    await expect(service.assertCanWriteRelease(RELEASE_ID, viewer)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a list for a workspace the user is not in', () => {
    const { service } = setup(ReleaseStatus.DRAFT);
    expect(() => service.listScope({ ...OWNER, workspaceId: 'workspace-2' as UUID })).toThrow(ForbiddenException);
    expect(service.listScope(OWNER)).toBe(WORKSPACE_ID);
    expect(service.listScope(ADMIN)).toBeUndefined();
  });

  it('checks ownership before status', async () => {
    const { service } = setup(ReleaseStatus.LIVE);
    await expect(service.assertCanWriteRelease(RELEASE_ID, STRANGER)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('skips the lock only when asked to', async () => {
    const { service } = setup(ReleaseStatus.LIVE);
    await expect(
      service.assertCanWriteRelease(RELEASE_ID, OWNER, { allowLocked: true }),
    ).resolves.toBeDefined();
  });
});
