import { WorkspaceRole } from '../../constants/workspace.constants';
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
  ARTIST_AGREEMENT_VERSION,
  ReleaseGenreType,
  ReleaseStatus,
  ReleaseTerritoryMode,
  ReleaseType,
} from '../../constants/release.constants';
import { AudioFileType } from '../../entities/audio-file.entity';
import { evaluateArtistRules, summarizeProgress } from './release-readiness.service';
import { ContributorRole } from '../../constants/contributor.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UUID } from '../../types/common.types';

const RELEASE_ID = '00000000-0000-0000-0000-000000000001' as UUID;
const STORE_ID = '00000000-0000-0000-0000-0000000000a1' as UUID;
const USER: AuthUser = { id: '00000000-0000-0000-0000-0000000000u1' as UUID, email: 'artist@lens.test', sessionId: 'session' as UUID,
  workspaceId: 'workspace-1' as UUID,
  workspaces: [{ id: 'workspace-1' as UUID, role: WorkspaceRole.OWNER }],
};

const futureDate = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

/** A release that passes every artist rule. */
const buildValidRelease = (): Release =>
  ({
    id: RELEASE_ID,
    title: 'First light',
    type: ReleaseType.SINGLE,
    status: ReleaseStatus.DRAFT,
    primaryLanguage: 'en',
    releaseAsap: false,
    autoAddNewStores: true,
    territoryMode: ReleaseTerritoryMode.WORLDWIDE,
    coverArtUrl: 'https://res.cloudinary.com/x/cover.jpg',
    coverArtWidth: 3000,
    coverArtHeight: 3000,
    coverArtChecksumSha256: 'a'.repeat(64),
    coverArtFileSizeBytes: 1024,
    digitalReleaseDate: futureDate(10),
    territories: [],
    releaseStores: [],
    tracks: [
      {
        id: 'track-1',
        title: 'Intro',
        trackNumber: 1,
        discNumber: 1,
        status: TrackStatus.DRAFT,
        audioFiles: [
          {
            isPrimary: true,
            fileType: AudioFileType.WAV,
            sampleRate: 44100,
            bitDepth: 16,
            checksumSha256: 'b'.repeat(64),
          },
        ],
        trackContributors: [{ role: ContributorRole.SONGWRITER }],
      },
    ],
    genres: [{ type: ReleaseGenreType.PRIMARY }],
  }) as unknown as Release;

const setup = (release: Release) => {
  const releaseRepository = {
    findOne: jest.fn().mockResolvedValue(release),
    findOneOrFail: jest.fn().mockResolvedValue(release),
    save: jest.fn().mockImplementation(async (r: Release) => r),
    softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const manager = { getRepository: jest.fn().mockReturnValue(releaseRepository) };
  // A confirmed email and no unverified primary artist, unless a test says otherwise.
  const query = jest.fn().mockImplementation(async (sql: string) =>
    sql.includes('email_verified_at') ? [{ verified: true }] : [],
  );
  const review = { assertNotHeldByOther: jest.fn().mockResolvedValue(undefined) };
  const dataSource = {
    manager,
    query,
    transaction: jest.fn().mockImplementation((work: (m: unknown) => unknown) => work(manager)),
  };
  const catalogAccess = { assertCanWriteRelease: jest.fn().mockResolvedValue(release) };
  const emailService = { sendEmail: jest.fn() };
  const defaults = {
    leadTimeDays: 7,
    applyBeforeSubmit: jest.fn().mockResolvedValue(release),
    applyAtCreation: jest.fn().mockResolvedValue(undefined),
  };
  // The real artist rules, over the fixture instead of the database.
  const readiness = {
    evaluate: jest.fn().mockImplementation(async () => {
      const issues = evaluateArtistRules(
        Object.assign(release, { mainArtistCount: 1 }),
        { today: new Date(), leadTimeDays: 7 },
      );
      return {
        release,
        issues,
        ready: !issues.some((issue) => issue.severity === 'error'),
        progress: summarizeProgress(issues),
      };
    }),
    assertComplete: jest.fn().mockResolvedValue([]),
  };
  const saver = { save: jest.fn().mockResolvedValue(undefined) };
  const identifiers = {
    assignCatalogNumber: jest.fn().mockResolvedValue(undefined),
    assignUpc: jest.fn().mockResolvedValue(undefined),
    assignIsrcs: jest.fn().mockResolvedValue(undefined),
  };

  const delivery = { enqueueForRelease: jest.fn().mockResolvedValue([]) };

  const service = new ReleaseService(
    releaseRepository as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    emailService as never,
    { wantsEmail: async () => true } as never,
    catalogAccess as never,
    dataSource as never,
    defaults as never,
    readiness as never,
    saver as never,
    identifiers as never,
    delivery as never,
    review as never,
    {} as never,
  );

  return { service, releaseRepository, defaults, readiness, identifiers, saver, delivery, query, review };
};

const SUBMIT = { rightsConfirmed: true };

describe('ReleaseService checks', () => {
  it('marks a complete release as VALIDATED after filling in the defaults', async () => {
    const { service, releaseRepository, defaults } = setup(buildValidRelease());

    const result = await service.validateRelease(RELEASE_ID, USER);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(defaults.applyBeforeSubmit).toHaveBeenCalled();
    expect(releaseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReleaseStatus.VALIDATED }),
    );
  });

  it('reports what the artist still owes, with the step and field, and writes nothing', async () => {
    const release = buildValidRelease();
    release.title = '';
    release.coverArtUrl = undefined;
    const { service, releaseRepository, defaults } = setup(release);

    const result = await service.validateRelease(RELEASE_ID, USER);

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ section: 'details', field: 'title', code: 'title.missing' }),
        expect.objectContaining({ section: 'music', field: 'coverArt', code: 'cover.missing' }),
      ]),
    );
    expect(result.errors).toHaveLength(2);
    expect(defaults.applyBeforeSubmit).not.toHaveBeenCalled();
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('reports a release that defaults could not finish instead of submitting it', async () => {
    const { service, readiness, releaseRepository } = setup(buildValidRelease());
    readiness.assertComplete.mockResolvedValue([
      { section: 'system', field: 'pLine', code: 'pLine.missing', message: 'The ℗ line is not set.', severity: 'error' },
    ]);

    const result = await service.submitRelease(RELEASE_ID, USER, SUBMIT);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(['The ℗ line is not set.']);
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('refuses to submit without the rights confirmation', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    await expect(service.submitRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.submitRelease(RELEASE_ID, USER, { rightsConfirmed: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('refuses to submit while the email address is not confirmed', async () => {
    const { service, releaseRepository, query } = setup(buildValidRelease());
    query.mockResolvedValue([{ verified: false }]);

    await expect(service.submitRelease(RELEASE_ID, USER, SUBMIT)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(releaseRepository.save).not.toHaveBeenCalled();
  });

  it('records the confirmation, assigns codes and validates the tracks on submit', async () => {
    const { service, identifiers, releaseRepository } = setup(buildValidRelease());

    const result = await service.submitRelease(RELEASE_ID, USER, SUBMIT);

    expect(result.release?.rightsConfirmedAt).toBeInstanceOf(Date);
    expect(result.release?.rightsConfirmedById).toBe(USER.id);
    expect(result.release?.agreementVersion).toBe(ARTIST_AGREEMENT_VERSION);
    expect(identifiers.assignUpc).toHaveBeenCalled();
    expect(identifiers.assignIsrcs).toHaveBeenCalled();
    expect(releaseRepository.update).toHaveBeenCalledWith(
      { releaseId: RELEASE_ID },
      { status: TrackStatus.VALIDATED },
    );
  });

  it('creates a draft from an empty body', async () => {
    const { service, releaseRepository, defaults } = setup(buildValidRelease());
    (releaseRepository as never as { create: jest.Mock }).create = jest
      .fn()
      .mockImplementation((value: Release) => value);

    const created = await service.createRelease({}, USER);

    expect(created).toEqual(
      expect.objectContaining({ title: '', type: ReleaseType.SINGLE, createdById: USER.id }),
    );
    expect(created.upc).toBeUndefined();
    expect(defaults.applyAtCreation).toHaveBeenCalled();
  });
});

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

    const result = await service.submitRelease(RELEASE_ID, USER, SUBMIT);

    expect(result.valid).toBe(false);
    expect(releaseRepository.save).not.toHaveBeenCalled();
    expect(release.status).toBe(ReleaseStatus.DRAFT);
  });

  it('moves a valid release to REVIEW on submit', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());

    const result = await service.submitRelease(RELEASE_ID, USER, SUBMIT);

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

  it('refuses to approve while a primary artist is not verified', async () => {
    const { service, releaseRepository, delivery, query } = setupInReview();
    query.mockResolvedValue([{ id: 'c-1', name: 'Not Yet', verificationStatus: 'PENDING_VERIFICATION' }]);

    await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'artist.unverified' }),
    });
    expect(releaseRepository.save).not.toHaveBeenCalled();
    expect(delivery.enqueueForRelease).not.toHaveBeenCalled();
  });

  it('queues the deliveries on approval and reports the release as delivering', async () => {
    const { service, delivery } = setupInReview();
    delivery.enqueueForRelease.mockResolvedValue([{ id: 'delivery-1' }]);

    const saved = await service.approveRelease(RELEASE_ID, USER);

    expect(delivery.enqueueForRelease).toHaveBeenCalledWith(RELEASE_ID, 'RELEASE', USER);
    expect(saved.status).toBe(ReleaseStatus.DELIVERING);
  });

  it('keeps the approval when the deliveries cannot be queued', async () => {
    const { service, delivery, notify } = setupInReview();
    delivery.enqueueForRelease.mockRejectedValue(new Error('queue is down'));

    const saved = await service.approveRelease(RELEASE_ID, USER);

    expect(saved.status).toBe(ReleaseStatus.APPROVED);
    expect(notify).toHaveBeenCalledWith(saved, 'APPROVED');
  });

  it('rejects a release in REVIEW back to DRAFT with notes', async () => {
    const { service, notify } = setupInReview();

    const saved = await service.rejectRelease(RELEASE_ID, { reasonCode: 'OTHER', reviewNotes: 'Cover is blurry' }, USER);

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
        service.rejectRelease(RELEASE_ID, { reasonCode: 'OTHER', reviewNotes: 'No' }, USER),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );

  it('returns 404 when approving or rejecting a missing release', async () => {
    const { service, releaseRepository } = setup(buildValidRelease());
    releaseRepository.findOne.mockResolvedValue(null);

    await expect(service.approveRelease(RELEASE_ID, USER)).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.rejectRelease(RELEASE_ID, { reasonCode: 'OTHER', reviewNotes: 'No' }, USER),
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

    await expect(service.submitRelease(RELEASE_ID, USER, SUBMIT)).rejects.toBeInstanceOf(ConflictException);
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

    const result = await service.submitRelease(RELEASE_ID, USER, SUBMIT);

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
