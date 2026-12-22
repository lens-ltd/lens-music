import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ReleaseService } from './releases.service';
import { Release } from '../../entities/release.entity';
import { TrackStatus } from '../../entities/track.entity';
import {
  ReleaseGenreType,
  ReleaseStatus,
  ReleaseType,
} from '../../constants/release.constants';
import { ContributorRole } from '../../constants/contributor.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UUID } from '../../types/common.types';

const RELEASE_ID = '00000000-0000-0000-0000-000000000001' as UUID;
const STORE_ID = '00000000-0000-0000-0000-0000000000a1' as UUID;
const USER: AuthUser = { id: '00000000-0000-0000-0000-0000000000u1' as UUID, email: 'artist@lens.test' };

const futureDate = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

/** A release that passes every rule in `validateReleaseContent`. */
const buildValidRelease = (): Release =>
  ({
    id: RELEASE_ID,
    title: 'First light',
    type: ReleaseType.SINGLE,
    status: ReleaseStatus.DRAFT,
    primaryLanguage: 'en',
    metadataLanguage: 'en',
    cLine: { year: 2026, owner: 'Artist' },
    pLine: { year: 2026, owner: 'Artist' },
    coverArtUrl: 'https://res.cloudinary.com/x/cover.jpg',
    coverArtWidth: 3000,
    coverArtHeight: 3000,
    coverArtChecksumSha256: 'a'.repeat(64),
    coverArtFileSizeBytes: 1024,
    originalReleaseDate: futureDate(10),
    digitalReleaseDate: futureDate(10),
    productionYear: 2026,
    territories: [],
    releaseStores: [
      { storeId: STORE_ID, store: { name: 'Spotify', ddexPartyId: 'PADPIDA2011021601H' } },
    ],
    tracks: [
      {
        id: 'track-1',
        title: 'Intro',
        status: TrackStatus.VALIDATED,
        trackContributors: [{ role: ContributorRole.SONGWRITER }],
      },
    ],
    genres: [{ type: ReleaseGenreType.PRIMARY }],
  }) as unknown as Release;

const setup = (release: Release) => {
  const releaseRepository = {
    findOne: jest.fn().mockResolvedValue(release),
    save: jest.fn().mockImplementation(async (r: Release) => r),
    softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const releaseContributorRepository = {
    findOne: jest.fn().mockResolvedValue({ role: ContributorRole.PRIMARY_ARTIST }),
  };
  const dealRepository = {
    find: jest.fn().mockResolvedValue([{ storeId: null, territories: ['RW'], excludedTerritories: [] }]),
  };
  const trackRightsControllerRepository = { exist: jest.fn().mockResolvedValue(true) };
  const catalogAccess = { assertCanWriteRelease: jest.fn().mockResolvedValue(release) };
  const emailService = { sendEmail: jest.fn() };

  const service = new ReleaseService(
    releaseRepository as never,
    releaseContributorRepository as never,
    {} as never,
    {} as never,
    {} as never,
    dealRepository as never,
    trackRightsControllerRepository as never,
    {} as never,
    emailService as never,
    catalogAccess as never,
  );

  return { service, releaseRepository, releaseContributorRepository, dealRepository, trackRightsControllerRepository };
};

describe('ReleaseService validation', () => {
  it('marks a complete release as VALIDATED', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    const result = await service.validateRelease(RELEASE_ID, USER);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(releaseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReleaseStatus.VALIDATED }),
    );
  });

  it('reports missing metadata and does not save', async () => {
    const release = buildValidRelease();
    release.primaryLanguage = undefined as never;
    release.coverArtUrl = undefined as never;
    release.pLine = null;
    const { service, releaseRepository } = setup(release);

    const result = await service.validateRelease(RELEASE_ID, USER);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        'Primary language is required',
        'Cover art is required',
        'P-line (year and owner) is required',
      ]),
    );
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('rejects cover art that is too small or not square', async () => {
    const release = buildValidRelease();
    release.coverArtWidth = 1400;
    release.coverArtHeight = 1500;
    const { service } = setup(release);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toEqual(
      expect.arrayContaining([
        'Cover art must be at least 3000x3000 pixels',
        'Cover art must have a square aspect ratio',
      ]),
    );
  });

  it('enforces date ordering', async () => {
    const release = buildValidRelease();
    release.digitalReleaseDate = futureDate(10) as never;
    release.preorderDate = futureDate(20) as never;
    release.originalReleaseDate = futureDate(30) as never;
    const { service } = setup(release);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toEqual(
      expect.arrayContaining([
        'Preorder date must be before the digital release date',
        'Original release date must not be after the digital release date',
      ]),
    );
  });

  it('requires the digital release date to be in the future', async () => {
    const release = buildValidRelease();
    release.originalReleaseDate = '2020-01-01' as never;
    release.digitalReleaseDate = '2020-01-01' as never;
    const { service } = setup(release);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toContain('Digital release date must be in the future');
  });

  it('enforces the track count for the release type', async () => {
    const release = buildValidRelease();
    release.type = ReleaseType.EP;
    const { service } = setup(release);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toContain('A ep must have at least 4 track(s), but has 1');
  });

  it('requires writer credits, rights and a primary artist', async () => {
    const release = buildValidRelease();
    (release.tracks[0] as { trackContributors: unknown[] }).trackContributors = [];
    const { service, releaseContributorRepository, trackRightsControllerRepository } = setup(release);
    releaseContributorRepository.findOne.mockResolvedValue(null);
    trackRightsControllerRepository.exist.mockResolvedValue(false);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toEqual(
      expect.arrayContaining([
        'Track "Intro" must have at least one songwriter, composer, or lyricist',
        'Track "Intro" must have at least one rights controller with MAKING_AVAILABLE_RIGHT',
        'At least one primary artist contributor is required',
      ]),
    );
  });

  it('requires a deal covering every selected store', async () => {
    const { service, dealRepository } = setup(buildValidRelease());
    dealRepository.find.mockResolvedValue([
      { storeId: 'another-store', territories: [], excludedTerritories: [] },
    ]);

    const { errors } = await service.validateRelease(RELEASE_ID, USER);

    expect(errors).toContain(
      'No active deal covers store "Spotify" (add a global deal or a deal for this store)',
    );
  });
});

/** A release waiting for review, with the notification email stubbed out. */
const setupInReview = () => {
  const release = buildValidRelease();
  release.status = ReleaseStatus.REVIEW;
  const ctx = setup(release);
  const notify = jest
    .spyOn(ctx.service as never as { notifyReleaseReviewOutcome: () => Promise<void> }, 'notifyReleaseReviewOutcome')
    .mockResolvedValue(undefined);
  return { ...ctx, release, notify };
};

describe('ReleaseService review transitions', () => {
  it('moves a valid release to VALIDATED on validate', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    const result = await service.validateRelease(RELEASE_ID, USER);

    expect(result.valid).toBe(true);
    expect(releaseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReleaseStatus.VALIDATED }),
    );
  });

  it('keeps the status when submit finds errors', async () => {
    const release = buildValidRelease();
    release.title = '';
    const { service, releaseRepository } = setup(release);

    const result = await service.submitRelease(RELEASE_ID, USER);

    expect(result.valid).toBe(false);
    expect(releaseRepository.save).not.toHaveBeenCalled();
    expect(release.status).toBe(ReleaseStatus.DRAFT);
  });

  it('moves a valid release to REVIEW on submit', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    const result = await service.submitRelease(RELEASE_ID, USER);

    expect(result.valid).toBe(true);
    expect(releaseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReleaseStatus.REVIEW }),
    );
  });

  it.each([ReleaseStatus.DRAFT, ReleaseStatus.APPROVED, ReleaseStatus.LIVE])(
    'refuses to approve a release in %s',
    async (status) => {
      const release = buildValidRelease();
      release.status = status;
      const { service } = setup(release);

      await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(
        ConflictException,
      );
    },
  );

  it('approves a release in REVIEW and notifies the artist', async () => {
    const { service, release, notify } = setupInReview();
    release.reviewNotes = 'Fix the cover';

    const saved = await service.approveRelease(RELEASE_ID, USER);

    expect(saved.status).toBe(ReleaseStatus.APPROVED);
    expect(saved.reviewedById).toBe(USER.id);
    expect(saved.reviewedAt).toBeInstanceOf(Date);
    expect(saved.reviewNotes).toBeUndefined();
    expect(notify).toHaveBeenCalledWith(saved, 'APPROVED');
  });

  it('rejects a release in REVIEW back to DRAFT with notes', async () => {
    const { service, notify } = setupInReview();

    const saved = await service.rejectRelease(RELEASE_ID, { reviewNotes: 'Cover is blurry' }, USER);

    expect(saved.status).toBe(ReleaseStatus.DRAFT);
    expect(saved.reviewNotes).toBe('Cover is blurry');
    expect(saved.reviewedById).toBe(USER.id);
    expect(notify).toHaveBeenCalledWith(saved, 'REJECTED');
  });

  it.each([ReleaseStatus.DRAFT, ReleaseStatus.APPROVED, ReleaseStatus.LIVE])(
    'refuses to reject a release in %s',
    async (status) => {
      const release = buildValidRelease();
      release.status = status;
      const { service } = setup(release);

      await expect(
        service.rejectRelease(RELEASE_ID, { reviewNotes: 'No' }, USER),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );

  it('returns 404 when approving or rejecting a missing release', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());
    releaseRepository.findOne.mockResolvedValue(null);

    await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.rejectRelease(RELEASE_ID, { reviewNotes: 'No' }, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('demotes a VALIDATED release to DRAFT when it is edited', async () => {
    const release = buildValidRelease();
    release.status = ReleaseStatus.VALIDATED;
    const { service, releaseRepository } = setup(release);

    await service.updateTerritories(RELEASE_ID, { territories: ['RW'] } as never, USER);

    expect(releaseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReleaseStatus.DRAFT, territories: ['RW'] }),
    );
  });

  const LOCKED = [
    ReleaseStatus.REVIEW,
    ReleaseStatus.APPROVED,
    ReleaseStatus.DELIVERING,
    ReleaseStatus.DELIVERED,
    ReleaseStatus.LIVE,
    ReleaseStatus.TAKEDOWN_REQUESTED,
    ReleaseStatus.TAKENDOWN,
  ];

  it.each(LOCKED)('refuses to submit a release in %s (LIFE-1)', async (status) => {
    const release = buildValidRelease();
    release.status = status;
    const { service, releaseRepository } = setup(release);

    await expect(service.submitRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(ConflictException);
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it.each(LOCKED)('refuses to validate a release in %s (LIFE-1)', async (status) => {
    const release = buildValidRelease();
    release.status = status;
    const { service, releaseRepository } = setup(release);

    await expect(service.validateRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(ConflictException);
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('submits from VALIDATED and records who submitted', async () => {
    const release = buildValidRelease();
    release.status = ReleaseStatus.VALIDATED;
    const { service } = setup(release);

    const result = await service.submitRelease(RELEASE_ID, USER);

    expect(result.release?.status).toBe(ReleaseStatus.REVIEW);
    expect(result.release?.submittedById).toBe(USER.id);
    expect(result.release?.submittedAt).toBeInstanceOf(Date);
  });

  it('blocks the submitter from approving their own release (LIFE-1)', async () => {
    const { service, release } = setupInReview();
    release.submittedById = USER.id;

    await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(ForbiddenException);
    expect(release.status).toBe(ReleaseStatus.REVIEW);
  });

  it('refuses to approve a release that no longer validates', async () => {
    const { service, release } = setupInReview();
    release.title = '';

    await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(BadRequestException);
    expect(release.status).toBe(ReleaseStatus.REVIEW);
  });

  it('soft-deletes a draft', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    await service.deleteRelease(RELEASE_ID, USER);

    expect(releaseRepository.softDelete).toHaveBeenCalledWith(RELEASE_ID);
  });

  it.each([ReleaseStatus.VALIDATED, ...LOCKED])(
    'refuses to delete a release in %s (LIFE-3)',
    async (status) => {
      const release = buildValidRelease();
      release.status = status;
      const { service, releaseRepository } = setup(release);

      await expect(service.deleteRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(ConflictException);
      expect(releaseRepository.softDelete).not.toHaveBeenCalled();
    },
  );
});
