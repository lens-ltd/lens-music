import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DPID_PATTERN } from '../../constants/ddex.constants';
import { DeliveryType } from '../../constants/delivery.constants';
import { Deal } from '../../entities/deal.entity';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseTerritoryDetail } from '../../entities/release-territory-detail.entity';
import { Track } from '../../entities/track.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { isValidUpc } from '../../helpers/releases.helper';
import { isValidIsrc } from '../../helpers/tracks.helper';
import {
  DeliveryBlockedError,
  DeliveryIssue,
} from '../delivery/adapters/delivery-adapter.interface';
import { DdexValidatorService, ERN_AVS_VERSION_ID } from './ddex-validator.service';
import { buildErnMessage } from './ern-message.builder';
import { releaseDisplayArtists } from './helpers/ern-artists.helper';
import { ErnReferenceManager } from './helpers/ern-reference-manager';
import {
  ErnAudioFile,
  ErnContext,
  ErnImageFile,
  ErnMessagingParty,
} from './interfaces/ern-context.interface';
import { PartnerProfileValidator } from './partner-profile.validator';

/** Everything about a release that a message is built from. */
export interface ErnReleaseData {
  release: Release;
  tracks: Track[];
  releaseContributors: ReleaseContributor[];
  trackContributorsMap: Map<string, TrackContributor[]>;
  releaseLabels: ReleaseLabel[];
  trackRightsControllersMap: Map<string, TrackRightsController[]>;
  genres: ReleaseGenre[];
  territoryDetails: ReleaseTerritoryDetail[];
}

export interface BuildMessageInput {
  data: ErnReleaseData;
  partner: DeliveryPartner;
  deals: Deal[];
  type: DeliveryType;
  messageId: string;
  takedownDate?: string;
  audioFiles?: Map<string, ErnAudioFile>;
  coverFile?: ErnImageFile;
  now?: Date;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(key(item)) ?? [];
    list.push(item);
    groups.set(key(item), list);
  }
  return groups;
}

/**
 * Builds the ERN 4.3 message for one release and one partner (DDEX-6). One
 * message per partner, not per store. Building a message records nothing: a
 * message id or a sent time is only ever written by the delivery module.
 */
@Injectable()
export class DdexErnGeneratorService {
  constructor(
    @InjectRepository(Release)
    private readonly releaseRepo: Repository<Release>,
    @InjectRepository(Track)
    private readonly trackRepo: Repository<Track>,
    @InjectRepository(ReleaseContributor)
    private readonly releaseContributorRepo: Repository<ReleaseContributor>,
    @InjectRepository(TrackContributor)
    private readonly trackContributorRepo: Repository<TrackContributor>,
    @InjectRepository(ReleaseLabel)
    private readonly releaseLabelRepo: Repository<ReleaseLabel>,
    @InjectRepository(TrackRightsController)
    private readonly trackRightsControllerRepo: Repository<TrackRightsController>,
    @InjectRepository(ReleaseGenre)
    private readonly releaseGenreRepo: Repository<ReleaseGenre>,
    @InjectRepository(ReleaseTerritoryDetail)
    private readonly territoryDetailRepo: Repository<ReleaseTerritoryDetail>,
    private readonly configService: ConfigService,
    private readonly validator: DdexValidatorService,
    private readonly partnerProfile: PartnerProfileValidator,
  ) {}

  /** Lens as the sender of every message, or null while no party id is configured. */
  sender(): ErnMessagingParty | null {
    const dpid = this.configService.get<string>('DDEX_SENDER_DPID')?.trim();
    if (!dpid || !DPID_PATTERN.test(dpid)) return null;
    const name = this.configService.get<string>('DDEX_SENDER_NAME')?.trim() || 'Lens Music';
    return { dpid, name };
  }

  /**
   * Who a message to this partner is addressed to. A sandbox partner without
   * a party id of its own gets test messages addressed to Lens itself, so a
   * manual package can be built before any recipient is onboarded.
   */
  recipient(partner: DeliveryPartner, sender: ErnMessagingParty): ErnMessagingParty | null {
    const dpid = partner.recipientDpid?.trim();
    if (dpid && DPID_PATTERN.test(dpid)) return { dpid, name: partner.name };
    return partner.isSandbox ? { dpid: sender.dpid, name: partner.name } : null;
  }

  async loadReleaseData(releaseId: string): Promise<ErnReleaseData> {
    const release = await this.releaseRepo.findOne({ where: { id: releaseId } });
    if (!release) throw new NotFoundException('Release not found');

    const tracks = await this.trackRepo.find({
      where: { releaseId },
      relations: { audioFiles: true },
      order: { discNumber: 'ASC', trackNumber: 'ASC' },
    });
    const trackIds = tracks.map((track) => track.id);
    const [releaseContributors, trackContributors, releaseLabels, rightsControllers, genres, territoryDetails] =
      await Promise.all([
        this.releaseContributorRepo.find({ where: { releaseId }, relations: { contributor: true } }),
        trackIds.length
          ? this.trackContributorRepo.find({
              where: { trackId: In(trackIds) },
              relations: { contributor: true },
            })
          : Promise.resolve([]),
        this.releaseLabelRepo.find({ where: { releaseId }, relations: { label: true } }),
        trackIds.length
          ? this.trackRightsControllerRepo.find({
              where: { trackId: In(trackIds) },
              relations: { contributor: true, label: true },
              order: { createdAt: 'ASC' },
            })
          : Promise.resolve([]),
        this.releaseGenreRepo.find({ where: { releaseId }, relations: { genre: true } }),
        this.territoryDetailRepo.find({ where: { releaseId }, order: { territory: 'ASC' } }),
      ]);

    return {
      release,
      tracks,
      releaseContributors,
      trackContributorsMap: groupBy(trackContributors, (item) => item.trackId),
      releaseLabels,
      trackRightsControllersMap: groupBy(rightsControllers, (item) => item.trackId),
      genres,
      territoryDetails,
    };
  }

  /**
   * What stops this release from being delivered to this partner, in words an
   * admin can act on. Empty means a message can be built.
   */
  blockers(data: ErnReleaseData, partner: DeliveryPartner, deals: Deal[]): DeliveryIssue[] {
    const issues: DeliveryIssue[] = [];
    const sender = this.sender();
    if (!sender) {
      issues.push({
        code: 'sender.dpidMissing',
        message:
          'Lens has no DDEX party id configured (DDEX_SENDER_DPID), so no message can be built',
      });
    } else if (!this.recipient(partner, sender)) {
      issues.push({
        code: 'partner.dpidMissing',
        message: `${partner.name} has no DDEX party id`,
      });
    }

    const { release, tracks } = data;
    if (!release.upc || !isValidUpc(release.upc)) {
      issues.push({ code: 'upc.missing', message: 'The release has no valid UPC' });
    }
    if (tracks.length === 0) {
      issues.push({ code: 'tracks.missing', message: 'The release has no tracks' });
    }
    const withoutIsrc = tracks.filter((track) => !track.isrc || !isValidIsrc(track.isrc));
    if (withoutIsrc.length > 0) {
      issues.push({
        code: 'isrc.missing',
        message: `No valid ISRC on: ${withoutIsrc.map((track) => track.title).join(', ')}`,
      });
    }
    if (!release.coverArtUrl) {
      issues.push({ code: 'cover.missing', message: 'The release has no cover art' });
    }
    if (!release.digitalReleaseDate) {
      issues.push({ code: 'releaseDate.missing', message: 'The release has no release date' });
    }
    if (deals.length === 0) {
      issues.push({ code: 'deals.missing', message: 'The release has no deals' });
    }
    const artists = releaseDisplayArtists({ ...data, refs: new ErnReferenceManager() } as ErnContext);
    if (!artists.some((artist) => artist.role === 'MainArtist')) {
      issues.push({ code: 'artist.missing', message: 'The release has no main artist' });
    }
    return issues;
  }

  /**
   * Builds and validates the message. Throws `DeliveryBlockedError` when the
   * release cannot be delivered or the message fails the schema; the error
   * carries every line of the reason.
   */
  async build(input: BuildMessageInput): Promise<{ xml: string; messageId: string }> {
    const { data, partner, deals } = input;
    const blockers = this.blockers(data, partner, deals);
    if (blockers.length > 0) {
      throw new DeliveryBlockedError(
        'The release cannot be delivered yet',
        'validation',
        blockers.map((issue) => issue.message),
      );
    }
    const sender = this.sender() as ErnMessagingParty;
    const ctx: ErnContext = {
      ...data,
      deals,
      sender,
      recipient: this.recipient(partner, sender) as ErnMessagingParty,
      messageId: input.messageId,
      createdAt: input.now ?? new Date(),
      isTest: partner.isSandbox,
      type: input.type,
      takedownDate: input.takedownDate,
      avsVersionId:
        typeof partner.config?.avsVersionId === 'string'
          ? partner.config.avsVersionId
          : ERN_AVS_VERSION_ID,
      audioFiles: input.audioFiles ?? new Map(),
      coverFile: input.coverFile,
      refs: new ErnReferenceManager(),
    };

    const profileIssues = this.partnerProfile.validate(partner.slug, ctx);
    if (profileIssues.length > 0) {
      throw new DeliveryBlockedError(
        `The release does not meet what ${partner.name} asks for`,
        'partner-profile',
        profileIssues.map((issue) => issue.message),
      );
    }

    const xml = buildErnMessage(ctx);
    const result = await this.validator.validate(xml);
    if (!result.valid) {
      throw new DeliveryBlockedError(
        'The generated message does not pass the ERN 4.3 schema',
        'schema',
        result.errors,
      );
    }
    return { xml, messageId: ctx.messageId };
  }
}
