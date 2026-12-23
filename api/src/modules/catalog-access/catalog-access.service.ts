import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { activeWorkspaceId, canInWorkspace } from '../../common/workspace-scope';
import { PERMISSIONS } from '../../constants/permission.constants';
import { Label } from '../../entities/label.entity';
import { Lyrics } from '../../entities/lyrics.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseNavigationFlow } from '../../entities/release-navigation-flow.entity';
import { Track } from '../../entities/track.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { ContributorVerificationStatus } from '../../constants/contributor.constants';
import { Contributor } from '../../entities/contributor.entity';
import { ContributorManager } from '../../entities/contributor-manager.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseStatus } from '../../constants/release.constants';
import { UUID } from '../../types/common.types';
import { describeReleaseStatus, isReleaseEditable } from '../releases/release-transitions';

export const FIXED_ON_STORES =
  'Stores already have these recordings, so the songs, their order, audio and codes stay as they are. For a new recording, make a new release';

export interface WriteReleaseOptions {
  /**
   * Skip the edit lock. Only for actions that carry their own status rule
   * (validate, submit, delete) or that are not edits to the release.
   */
  allowLocked?: boolean;
  /** The action changes the songs, their order, audio or codes, which a change to a live release may not. */
  touchesRecordings?: boolean;
}

@Injectable()
export class CatalogAccessService {
  constructor(
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    @InjectRepository(Track)
    private readonly trackRepository: Repository<Track>,
    @InjectRepository(Lyrics)
    private readonly lyricsRepository: Repository<Lyrics>,
    @InjectRepository(Label)
    private readonly labelRepository: Repository<Label>,
    @InjectRepository(ReleaseContributor)
    private readonly releaseContributorRepository: Repository<ReleaseContributor>,
    @InjectRepository(ReleaseNavigationFlow)
    private readonly releaseNavigationFlowRepository: Repository<ReleaseNavigationFlow>,
    @InjectRepository(TrackContributor)
    private readonly trackContributorRepository: Repository<TrackContributor>,
  ) {}

  canManageAllReleases(user?: AuthUser): boolean {
    return Boolean(
      user?.permissions?.includes(PERMISSIONS.MANAGE_ALL_RELEASES),
    );
  }

  canReviewReleases(user?: AuthUser): boolean {
    return Boolean(user?.permissions?.includes(PERMISSIONS.REVIEW_RELEASE));
  }

  /** Staff read every workspace's releases; everyone else reads by membership. */
  canReadAcrossWorkspaces(user?: AuthUser): boolean {
    return this.canManageAllReleases(user) || this.canReviewReleases(user);
  }

  /** The workspace a list is limited to, or undefined for staff, who see all. */
  listScope(user: AuthUser): UUID | undefined {
    return this.canReadAcrossWorkspaces(user) ? undefined : activeWorkspaceId(user);
  }

  /**
   * Who may be credited on a release: contributors of its workspace, verified
   * ones from any other, ones the user is assigned to manage, and whoever is
   * credited on it already. Staff who read every contributor may use any.
   */
  async assertCanCredit(
    workspaceId: UUID,
    contributorIds: UUID[],
    user: AuthUser,
    options: { releaseId?: UUID; manager?: EntityManager } = {},
  ): Promise<void> {
    const ids = [...new Set(contributorIds)];
    if (ids.length === 0) return;
    const manager = options.manager ?? this.releaseRepository.manager;
    const contributors = await manager.getRepository(Contributor).find({
      where: { id: In(ids) },
      select: ['id', 'workspaceId', 'verificationStatus'],
    });
    if (contributors.length !== ids.length) throw new NotFoundException('Contributor not found');
    if (user.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS)) return;

    const refused = contributors
      .filter(
        (contributor) =>
          contributor.workspaceId !== workspaceId &&
          contributor.verificationStatus !== ContributorVerificationStatus.VERIFIED,
      )
      .map((contributor) => contributor.id);
    if (refused.length === 0) return;

    const [managed, credited] = await Promise.all([
      manager.getRepository(ContributorManager).find({
        where: { userId: user.id, contributorId: In(refused) },
        select: ['id', 'contributorId'],
      }),
      options.releaseId ? this.creditedOn(options.releaseId, refused, manager) : [],
    ]);
    const allowed = new Set([...managed.map((row) => row.contributorId), ...credited]);
    if (refused.some((id) => !allowed.has(id))) {
      // The same answer as for one that does not exist.
      throw new NotFoundException('Contributor not found');
    }
  }

  /** Edit access to a track, and the right to name this contributor and label on it. */
  async assertCanCreditOnTrack(
    trackId: UUID,
    contributorId: UUID | null | undefined,
    user: AuthUser,
    labelId?: UUID | null,
  ): Promise<void> {
    const track = await this.getTrack(trackId);
    const release = await this.assertCanWriteRelease(track.releaseId, user);
    const options = { releaseId: release.id };
    if (contributorId) await this.assertCanCredit(release.workspaceId, [contributorId], user, options);
    if (labelId) await this.assertCanUseLabel(release.workspaceId, labelId, user, options);
  }

  private async creditedOn(releaseId: UUID, ids: UUID[], manager: EntityManager): Promise<UUID[]> {
    const rows: Array<{ id: UUID }> = await manager.query(
      `SELECT "contributor_id" AS "id" FROM "release_contributors"
       WHERE "release_id" = $1 AND "contributor_id" = ANY($2::uuid[])
       UNION
       SELECT tc."contributor_id" FROM "track_contributors" tc JOIN "tracks" t ON t."id" = tc."track_id"
       WHERE t."release_id" = $1 AND t."deleted_at" IS NULL AND tc."contributor_id" = ANY($2::uuid[])`,
      [releaseId, ids],
    );
    return rows.map((row) => row.id);
  }

  /** A release carries labels of its own workspace, or one it has already. */
  async assertCanUseLabel(
    workspaceId: UUID,
    labelId: UUID,
    user: AuthUser,
    options: { releaseId?: UUID; manager?: EntityManager } = {},
  ): Promise<void> {
    const manager = options.manager ?? this.releaseRepository.manager;
    const label = await manager
      .getRepository(Label)
      .findOne({ where: { id: labelId }, select: ['id', 'workspaceId'] });
    if (!label) throw new NotFoundException('Label not found');
    if (label.workspaceId === workspaceId || this.canManageAllReleases(user)) return;
    const attached =
      options.releaseId &&
      (await manager
        .getRepository(ReleaseLabel)
        .exist({ where: { releaseId: options.releaseId, labelId } }));
    if (!attached) throw new NotFoundException('Label not found');
  }

  async assertCanReadLabel(labelId: UUID, user: AuthUser): Promise<void> {
    if (this.canReadAcrossWorkspaces(user)) return;
    const label = await this.labelRepository.findOne({ where: { id: labelId } });
    if (!label || !canInWorkspace(user, label.workspaceId, 'VIEW')) {
      throw new NotFoundException('Label not found');
    }
  }

  canReadRelease(release: Release, user: AuthUser): boolean {
    return canInWorkspace(user, release.workspaceId, 'VIEW') || this.canReadAcrossWorkspaces(user);
  }

  async assertCanReadRelease(releaseId: UUID, user: AuthUser): Promise<Release> {
    const release = await this.getRelease(releaseId);
    if (!this.canReadRelease(release, user)) {
      throw new ForbiddenException('You do not have access to this release');
    }
    return release;
  }

  /**
   * Workspace role and the edit lock (LIFE-2): a release and its children can be
   * changed while it is a draft or validated. Once it is in review only a
   * user with MANAGE_ALL_RELEASES may edit it, and after approval nobody may.
   */
  async assertCanWriteRelease(
    releaseId: UUID,
    user: AuthUser,
    options: WriteReleaseOptions = {},
  ): Promise<Release> {
    const release = await this.getRelease(releaseId);
    const managesAll = this.canManageAllReleases(user);
    if (!canInWorkspace(user, release.workspaceId, 'EDIT') && !managesAll) {
      throw new ForbiddenException('You cannot modify this release');
    }
    if (!options.allowLocked) {
      this.assertReleaseUnlocked(release, managesAll);
    }
    if (options.touchesRecordings && release.revisionOfId) throw new ConflictException(FIXED_ON_STORES);
    return release;
  }

  private assertReleaseUnlocked(release: Release, managesAll: boolean): void {
    if (isReleaseEditable(release.status)) return;
    if (release.status === ReleaseStatus.REVIEW && managesAll) return;
    throw new ConflictException(
      `This release is ${describeReleaseStatus(release.status)} and can no longer be edited`,
    );
  }

  async assertCanReadTrack(trackId: UUID, user: AuthUser): Promise<Track> {
    const track = await this.getTrack(trackId);
    await this.assertCanReadRelease(track.releaseId, user);
    return track;
  }

  async assertCanWriteTrack(trackId: UUID, user: AuthUser, options: WriteReleaseOptions = {}): Promise<Track> {
    const track = await this.getTrack(trackId);
    await this.assertCanWriteRelease(track.releaseId, user, options);
    return track;
  }

  async assertCanReadLyrics(lyricsId: UUID, user: AuthUser): Promise<Lyrics> {
    const lyrics = await this.getLyrics(lyricsId);
    await this.assertCanReadTrack(lyrics.trackId, user);
    return lyrics;
  }

  async assertCanWriteLyrics(lyricsId: UUID, user: AuthUser): Promise<Lyrics> {
    const lyrics = await this.getLyrics(lyricsId);
    await this.assertCanWriteTrack(lyrics.trackId, user);
    return lyrics;
  }

  async assertCanWriteLabel(labelId: UUID, user: AuthUser): Promise<Label> {
    const label = await this.labelRepository.findOne({ where: { id: labelId } });
    if (!label) {
      throw new NotFoundException('Label not found');
    }
    if (!canInWorkspace(user, label.workspaceId, 'EDIT') && !this.canManageAllReleases(user)) {
      throw new ForbiddenException('You cannot modify this label');
    }
    return label;
  }

  async assertCanWriteReleaseContributor(id: UUID, user: AuthUser): Promise<void> {
    const item = await this.releaseContributorRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Release contributor not found');
    await this.assertCanWriteRelease(item.releaseId, user);
  }

  async assertCanWriteReleaseNavigationFlow(id: UUID, user: AuthUser): Promise<void> {
    const flow = await this.releaseNavigationFlowRepository.findOne({ where: { id } });
    if (!flow) throw new NotFoundException('Release navigation flow not found');
    // Wizard progress is bookkeeping, not an edit to the release.
    await this.assertCanWriteRelease(flow.releaseId, user, { allowLocked: true });
  }

  async assertCanWriteTrackContributor(id: UUID, user: AuthUser): Promise<void> {
    const item = await this.trackContributorRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Track contributor not found');
    await this.assertCanWriteTrack(item.trackId, user);
  }

  private async getRelease(releaseId: UUID): Promise<Release> {
    const release = await this.releaseRepository.findOne({
      where: { id: releaseId },
    });
    if (!release) {
      throw new NotFoundException('Release not found');
    }
    return release;
  }

  private async getTrack(trackId: UUID): Promise<Track> {
    const track = await this.trackRepository.findOne({ where: { id: trackId } });
    if (!track) {
      throw new NotFoundException('Track not found');
    }
    return track;
  }

  private async getLyrics(lyricsId: UUID): Promise<Lyrics> {
    const lyrics = await this.lyricsRepository.findOne({ where: { id: lyricsId } });
    if (!lyrics) {
      throw new NotFoundException('Lyrics not found');
    }
    return lyrics;
  }
}
