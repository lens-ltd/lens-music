import { ConflictException, ForbiddenException } from '@nestjs/common';
import { CatalogAccessService } from './catalog-access.service';
import { PERMISSIONS } from '../../constants/permission.constants';
import { ReleaseStatus } from '../../constants/release.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UUID } from '../../types/common.types';

const RELEASE_ID = 'release-1' as UUID;
const OWNER: AuthUser = { id: 'owner' as UUID, email: 'owner@lens.test', permissions: [] };
const STRANGER: AuthUser = { id: 'stranger' as UUID, email: 's@lens.test', permissions: [] };
const ADMIN: AuthUser = {
  id: 'admin' as UUID,
  email: 'admin@lens.test',
  permissions: [PERMISSIONS.MANAGE_ALL_RELEASES],
};

const setup = (status: ReleaseStatus) => {
  const release = { id: RELEASE_ID, status, createdById: OWNER.id };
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
