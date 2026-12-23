import { FIXED_ON_STORES } from '../catalog-access/catalog-access.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Track } from "../../entities/track.entity";
import { AudioFile, AudioFileType } from "../../entities/audio-file.entity";
import { TrackContributor } from "../../entities/track-contributor.entity";
import { CreateTrackDto } from "./dto/create-track.dto";
import { UpdateTrackDto } from "./dto/update-track.dto";
import { ReorderTracksDto } from "./dto/reorder-tracks.dto";
import { RegisterAudioDto } from "./dto/register-audio.dto";
import { UUID } from "../../types/common.types";
import {
  CloudinaryAudioUploaderService,
  UploadSignatureResult,
} from "../uploads/cloudinary-audio-uploader.service";
import { TrackStatus } from "../../entities/track.entity";
import { isValidIsrc, normalizeIsrc } from "../../helpers/tracks.helper";
import { ContributorRole } from "../../constants/contributor.constants";
import {
  isValidIswc,
  sortContributorsForDisplay,
} from "../../helpers/releases.helper";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { pipeline } from "stream/promises";
import { PendingUploadsService } from "../uploads/pending-uploads.service";
import { Release } from "../../entities/release.entity";
import { ReleaseContributor } from "../../entities/release-contributor.entity";
import { ReleaseStatus } from "../../constants/release.constants";
import { BulkCreateTracksDto } from "./dto/bulk-tracks.dto";
import { transition } from "../releases/release-transitions";
import { DeletedAudioService } from "./deleted-audio.service";
import { AudioProbeService } from "./audio-probe.service";
import { createAudioLink } from "./audio-link";
import { parseAudioUrl, storedAudioUrl } from "../uploads/audio-location";
import { titleFromFilename } from "./track-audio.helpers";

@Injectable()
export class TrackService {
  private readonly logger = new Logger(TrackService.name);

  constructor(
    @InjectRepository(Track)
    private readonly trackRepository: Repository<Track>,
    @InjectRepository(AudioFile)
    private readonly audioFileRepository: Repository<AudioFile>,
    @InjectRepository(TrackContributor)
    private readonly trackContributorRepository: Repository<TrackContributor>,
    private readonly cloudinaryAudioUploaderService: CloudinaryAudioUploaderService,
    private readonly audioProbe: AudioProbeService,
    private readonly deletedAudio: DeletedAudioService,
    private readonly pendingUploads: PendingUploadsService,
  ) {}

  /** Refuses a file that is not in this release's own upload folder. */
  /** The address to keep for an upload, once it is known to be this folder's. */
  private ownUpload(secureUrl: string, publicId: string, folders: string[]): string {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const location = parseAudioUrl(secureUrl, cloudName);
    if (location?.publicId !== publicId || !folders.some((folder) => publicId.startsWith(`${folder}/`))) {
      throw new BadRequestException("This file was not uploaded for this release");
    }
    return storedAudioUrl(location, cloudName as string);
  }

  /** A signature that lets the browser upload audio for this release. */
  getReleaseUploadSignature(releaseId: UUID): Promise<UploadSignatureResult> {
    return this.pendingUploads.sign(
      `releases/${releaseId}/audio`,
    );
  }

  /**
   * One track per uploaded file (WIZ-33): titled from the file name, numbered
   * after the tracks already there, credited to the release's main artists.
   * The server then reads each file itself; until it has, the audio has no
   * sample rate, bit depth or checksum.
   */
  async createTracksFromUploads(
    releaseId: UUID,
    dto: BulkCreateTracksDto,
    userId: UUID,
  ): Promise<Track[]> {
    for (const file of dto.files) {
      this.ownUpload(file.secureUrl, file.publicId, [`releases/${releaseId}/audio`]);
    }

    const created = await this.trackRepository.manager.transaction(async (manager) => {
      const trackRepository = manager.getRepository(Track);
      const release = await manager.getRepository(Release).findOne({
        where: { id: releaseId },
      });
      if (!release) throw new NotFoundException("Release not found");

      const raw = await trackRepository
        .createQueryBuilder("track")
        .select("MAX(track.track_number)", "maxTrackNumber")
        .where("track.release_id = :releaseId", { releaseId })
        .andWhere("track.disc_number = 1")
        .getRawOne<{ maxTrackNumber: string | null }>();
      let trackNumber = Number(raw?.maxTrackNumber || 0);

      const artists = await manager.getRepository(ReleaseContributor).find({
        where: { releaseId, role: ContributorRole.PRIMARY_ARTIST },
        order: { sequenceNumber: "ASC", createdAt: "ASC" },
      });

      const result: { track: Track; audioFile: AudioFile }[] = [];
      for (const file of dto.files) {
        trackNumber += 1;
        const track = await trackRepository.save(
          trackRepository.create({
            releaseId,
            title: (file.title?.trim() || titleFromFilename(file.originalFilename)).slice(0, 500),
            discNumber: 1,
            trackNumber,
            // Replaced by the measured length once the file has been read.
            durationMs: 0,
            primaryLanguage: release.primaryLanguage,
            createdById: userId,
          }),
        );
        if (artists.length > 0) {
          await manager.getRepository(TrackContributor).save(
            artists.map((artist) =>
              manager.getRepository(TrackContributor).create({
                trackId: track.id,
                contributorId: artist.contributorId,
                role: ContributorRole.PRIMARY_ARTIST,
                sequenceNumber: artist.sequenceNumber,
                createdById: userId,
              }),
            ),
          );
        }
        const audioFile = await manager.getRepository(AudioFile).save(
          manager.getRepository(AudioFile).create({
            trackId: track.id,
            fileType: AudioFileType.ORIGINAL,
            storagePath: this.ownUpload(file.secureUrl, file.publicId, [`releases/${releaseId}/audio`]),
            cloudinaryPublicId: file.publicId,
            fileSizeBytes: file.bytes,
            originalFilename: file.originalFilename,
            isPrimary: true,
            uploadedById: userId,
          }),
        );
        result.push({ track, audioFile });
      }

      if (release.status === ReleaseStatus.VALIDATED) {
        transition(release, ReleaseStatus.DRAFT);
        await manager.getRepository(Release).save(release);
      }
      return result;
    });

    await this.pendingUploads.registered(dto.files.map((file) => file.publicId));
    for (const { audioFile } of created) {
      await this.audioProbe.enqueue(audioFile.id);
    }
    return created.map(({ track, audioFile }) =>
      Object.assign(track, { audioFiles: [audioFile] }),
    );
  }

  private normalizeTrackStringFields<T extends Partial<Track>>(track: T): T {
    if (typeof track.primaryLanguage === "string") {
      track.primaryLanguage =
        track.primaryLanguage.trim() as T["primaryLanguage"];
    }

    if (typeof track.isrc === "string") {
      track.isrc = normalizeIsrc(track.isrc) as T["isrc"];
    }

    return track;
  }

  private async parseAudioBuffer(file: Express.Multer.File): Promise<{
    format: {
      sampleRate?: number;
      bitsPerSample?: number;
      numberOfChannels?: number;
      duration?: number;
    };
  } | null> {
    try {
      const musicMetadata = require("music-metadata") as {
        parseFile: (
          path: string,
          options?: { duration?: boolean },
        ) => Promise<{
          format: {
            sampleRate?: number;
            bitsPerSample?: number;
            numberOfChannels?: number;
            duration?: number;
          };
        }>;
      };

      return await musicMetadata.parseFile(file.path, { duration: true });
    } catch (error) {
      this.logger.warn(
        `music-metadata parser unavailable for ${file.originalname}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async extractAudioMetadata(
    file: Express.Multer.File,
  ): Promise<
    Partial<
      Pick<AudioFile, "sampleRate" | "bitDepth" | "channels" | "durationMs">
    >
  > {
    try {
      const metadata = await this.parseAudioBuffer(file);
      if (!metadata) {
        return {};
      }
      const format = metadata.format;

      return {
        sampleRate:
          typeof format.sampleRate === "number" &&
          Number.isFinite(format.sampleRate)
            ? Math.round(format.sampleRate)
            : undefined,
        bitDepth:
          typeof format.bitsPerSample === "number" &&
          Number.isFinite(format.bitsPerSample)
            ? Math.round(format.bitsPerSample)
            : undefined,
        channels:
          typeof format.numberOfChannels === "number" &&
          Number.isFinite(format.numberOfChannels)
            ? Math.round(format.numberOfChannels)
            : undefined,
        durationMs:
          typeof format.duration === "number" &&
          Number.isFinite(format.duration)
            ? Math.round(format.duration * 1000)
            : undefined,
      };
    } catch (error) {
      this.logger.warn(
        `Failed to extract audio metadata from ${file.originalname}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {};
    }
  }

  async createTrack(dto: CreateTrackDto, userId: UUID): Promise<Track> {
    return this.trackRepository.manager.transaction(async (manager) => {
      const trackRepository = manager.getRepository(Track);
      const release = await manager.getRepository(Release).findOne({
        where: { id: dto.releaseId },
      });

      if (!release) {
        throw new NotFoundException("Release not found");
      }

      const discNumber = 1;
      const raw = await trackRepository
        .createQueryBuilder("track")
        .select("MAX(track.track_number)", "maxTrackNumber")
        .where("track.release_id = :releaseId", { releaseId: dto.releaseId })
        .andWhere("track.disc_number = :discNumber", { discNumber })
        .getRawOne<{ maxTrackNumber: string | null }>();

      const track = await trackRepository.save(
        trackRepository.create({
          releaseId: dto.releaseId,
          title: dto.title,
          titleVersion: dto.titleVersion,
          discNumber,
          trackNumber: Number(raw?.maxTrackNumber || 0) + 1,
          durationMs: 30000,
          cLineYear: release.cLine?.year,
          cLineOwner: release.cLine?.owner,
          pLineYear: release.pLine?.year,
          pLineOwner: release.pLine?.owner,
          createdById: userId,
        }),
      );

      const primaryArtist = await manager
        .getRepository(ReleaseContributor)
        .findOne({
          where: {
            releaseId: dto.releaseId,
            role: ContributorRole.PRIMARY_ARTIST,
          },
          order: { sequenceNumber: "ASC", createdAt: "ASC" },
        });

      if (primaryArtist) {
        await manager.getRepository(TrackContributor).save(
          manager.getRepository(TrackContributor).create({
            trackId: track.id,
            contributorId: primaryArtist.contributorId,
            role: ContributorRole.PRIMARY_ARTIST,
            sequenceNumber: primaryArtist.sequenceNumber,
            createdById: userId,
          }),
        );
      }

      return track;
    });
  }

  async deleteTrack(id: UUID): Promise<void> {
    const track = await this.trackRepository.findOne({
      where: { id },
      relations: ["release"],
    });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    if (
      ![ReleaseStatus.DRAFT, ReleaseStatus.VALIDATED].includes(
        track.release.status,
      )
    ) {
      throw new ConflictException(
        "Tracks cannot be deleted after the release has been submitted",
      );
    }

    await this.trackRepository.manager.transaction(async (manager) => {
      await manager.getRepository(Track).softDelete(id);
      // Two steps through negative numbers: one step can meet a number that
      // the next row has not given up yet.
      const later = `"release_id" = $1 AND "disc_number" = $2 AND "deleted_at" IS NULL`;
      await manager.query(
        `UPDATE "tracks" SET "track_number" = -"track_number" WHERE ${later} AND "track_number" > $3`,
        [track.releaseId, track.discNumber, track.trackNumber],
      );
      await manager.query(
        `UPDATE "tracks" SET "track_number" = -"track_number" - 1 WHERE ${later} AND "track_number" < 0`,
        [track.releaseId, track.discNumber],
      );

      if (track.release.status === ReleaseStatus.VALIDATED) {
        await manager.getRepository(Release).update(track.releaseId, {
          status: ReleaseStatus.DRAFT,
        });
      }
    });
    await this.deletedAudio.schedule(id);
  }

  async updateTrack(id: UUID, dto: UpdateTrackDto): Promise<Track> {
    const track = await this.trackRepository.findOne({ where: { id } });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    const normalizedDto = this.normalizeTrackStringFields({ ...dto });

    const hasChanges = Object.entries(normalizedDto).some(([key, value]) => {
      return track[key as keyof Track] !== value;
    });

    if (!hasChanges) {
      return this.normalizeTrackStringFields(track);
    }

    const isMoved = (['isrc', 'discNumber', 'trackNumber'] as const).some(
      (field) => normalizedDto[field] !== undefined && (normalizedDto[field] || null) !== (track[field] || null),
    );
    if (track.revisionOfId && isMoved) throw new ConflictException(FIXED_ON_STORES);
    Object.assign(track, normalizedDto);
    track.status = TrackStatus.DRAFT;

    return this.normalizeTrackStringFields(
      await this.trackRepository.save(track),
    );
  }

  async reorderTracks(dto: ReorderTracksDto): Promise<Track[]> {
    const { releaseId, trackIds } = dto;

    const tracks = await this.trackRepository.find({
      where: { releaseId: releaseId as UUID },
    });

    const uniqueTrackIds = new Set(trackIds);

    if (
      uniqueTrackIds.size !== trackIds.length ||
      uniqueTrackIds.size !== tracks.length ||
      !tracks.every((track) => uniqueTrackIds.has(track.id))
    ) {
      throw new BadRequestException(
        "trackIds must contain exactly the tracks belonging to this release",
      );
    }

    const trackById = new Map(tracks.map((track) => [track.id, track]));
    // Offset strictly above every existing track_number so the phase-1
    // shift can never collide with a not-yet-updated row, dodging the
    // (releaseId, discNumber, trackNumber) unique constraint mid-renumber.
    const offset =
      Math.max(0, ...tracks.map((track) => track.trackNumber)) + 1;

    await this.trackRepository.manager.transaction(async (manager) => {
      const trackRepository = manager.getRepository(Track);

      // Phase 1: shift every track_number into a non-colliding range.
      for (const track of tracks) {
        await trackRepository.update(track.id, {
          trackNumber: track.trackNumber + offset,
        });
      }

      // Phase 2: assign final 1..N in the requested order, per disc.
      const nextNumberByDisc = new Map<number, number>();

      for (const trackId of trackIds) {
        const track = trackById.get(trackId)!;
        const nextNumber = nextNumberByDisc.get(track.discNumber) ?? 1;
        nextNumberByDisc.set(track.discNumber, nextNumber + 1);

        await trackRepository.update(track.id, {
          trackNumber: nextNumber,
          status: TrackStatus.DRAFT,
        });
      }
    });

    return this.trackRepository.find({
      where: { releaseId: releaseId as UUID },
      order: { discNumber: "ASC", trackNumber: "ASC" },
    });
  }

  async validateTrack(id: UUID): Promise<{ valid: boolean; errors: string[] }> {
    const track = await this.trackRepository.findOne({
      where: { id },
      relations: ["audioFiles", "trackContributors"],
    });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    const errors: string[] = [];

    if (!track.title) {
      errors.push("Title is required");
    }

    if (!track.primaryLanguage) {
      errors.push("Primary language is required");
    }

    const normalizedIsrc =
      typeof track.isrc === "string" ? normalizeIsrc(track.isrc) : undefined;

    // No ISRC is fine: Lens assigns one when the release is submitted (ID-2).
    if (normalizedIsrc && !isValidIsrc(normalizedIsrc)) {
      errors.push("ISRC format is invalid");
    } else if (track.isrc !== normalizedIsrc) {
      track.isrc = normalizedIsrc;
    }

    if (track.iswc && !isValidIswc(track.iswc)) {
      errors.push("ISWC format is invalid");
    }

    if (!track.cLineYear) {
      errors.push("C-line year is required");
    }

    if (!track.cLineOwner) {
      errors.push("C-line owner is required");
    }

    if (!track.pLineYear) {
      errors.push("P-line year is required");
    }

    if (!track.pLineOwner) {
      errors.push("P-line owner is required");
    }

    if (!track.audioFiles || track.audioFiles.length === 0) {
      errors.push("At least one audio file is required");
    } else {
      const primaryAudioFile =
        track.audioFiles.find((audioFile) => audioFile.isPrimary) ??
        track.audioFiles[0];

      if (!primaryAudioFile.sampleRate) {
        errors.push("Primary audio file sample rate is required");
      } else if (primaryAudioFile.sampleRate < 44100) {
        errors.push("Primary audio file sample rate must be at least 44100 Hz");
      }

      if (!primaryAudioFile.bitDepth) {
        errors.push("Primary audio file bit depth is required");
      } else if (primaryAudioFile.bitDepth < 16) {
        errors.push("Primary audio file bit depth must be at least 16-bit");
      }

      if (!primaryAudioFile.checksumSha256) {
        errors.push("Primary audio file checksum is required");
      }
    }

    if (!track.trackContributors || track.trackContributors.length === 0) {
      errors.push("At least one contributor is required");
    } else {
      const writingRoles = [
        ContributorRole.SONGWRITER,
        ContributorRole.COMPOSER,
        ContributorRole.LYRICIST,
      ];
      const hasWritingCredit = track.trackContributors.some((tc) =>
        writingRoles.includes(tc.role),
      );
      if (!hasWritingCredit) {
        errors.push(
          "At least one songwriter, composer, or lyricist is required",
        );
      }
    }

    // Primary audio must be lossless (WAV or FLAC)
    if (track.audioFiles && track.audioFiles.length > 0) {
      const primaryAudioFile =
        track.audioFiles.find((af) => af.isPrimary) ?? track.audioFiles[0];
      const losslessTypes = [
        AudioFileType.WAV,
        AudioFileType.FLAC,
        AudioFileType.ORIGINAL,
      ];
      if (!losslessTypes.includes(primaryAudioFile.fileType)) {
        errors.push(
          "Primary audio file must be in a lossless format (WAV or FLAC)",
        );
      }
    }

    if (track.previewStartMs !== undefined && !track.previewDurationMs) {
      track.previewDurationMs = 30000;
    }

    if (errors.length === 0) {
      track.status = TrackStatus.VALIDATED;
      await this.trackRepository.save(track);
    }

    return { valid: errors.length === 0, errors };
  }

  async uploadAudio(
    trackId: UUID,
    file: Express.Multer.File,
    userId: UUID,
  ): Promise<AudioFile> {
    const track = await this.trackRepository.findOne({
      where: { id: trackId },
    });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    const previousAudioFiles = await this.audioFileRepository.find({
      where: { trackId },
    });

    const uploadResult = await this.cloudinaryAudioUploaderService.uploadAudio({
      file,
      folder: `tracks/${trackId}/audio`,
    });
    const extractedMetadata = await this.extractAudioMetadata(file);
    const hash = createHash("sha256");
    await pipeline(createReadStream(file.path), hash);
    const checksumSha256 = hash.digest("hex");

    for (const prev of previousAudioFiles) {
      if (prev.cloudinaryPublicId) {
        await this.cloudinaryAudioUploaderService.destroyAudio(
          prev.cloudinaryPublicId,
        );
      }
    }

    await this.audioFileRepository.delete({ trackId });

    const audioFile = this.audioFileRepository.create({
      trackId,
      fileType: AudioFileType.ORIGINAL,
      storagePath: uploadResult.location,
      cloudinaryPublicId: uploadResult.publicId,
      fileSizeBytes: uploadResult.bytes,
      checksumSha256,
      durationMs: extractedMetadata.durationMs ?? uploadResult.durationMs,
      sampleRate: extractedMetadata.sampleRate,
      bitDepth: extractedMetadata.bitDepth,
      channels: extractedMetadata.channels ?? 2,
      isPrimary: true,
      uploadedById: userId,
    });

    // Update track duration if we got it from the upload
    const nextTrackUpdate: Partial<Track> = {
      status: TrackStatus.DRAFT,
    };

    const canonicalDurationMs =
      extractedMetadata.durationMs ?? uploadResult.durationMs;

    if (canonicalDurationMs) {
      nextTrackUpdate.durationMs = canonicalDurationMs;
    }

    await this.trackRepository.update(trackId, nextTrackUpdate);

    return this.audioFileRepository.save(audioFile);
  }

  async getUploadSignature(trackId: UUID): Promise<UploadSignatureResult> {
    const track = await this.trackRepository.findOne({
      where: { id: trackId },
    });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    return this.pendingUploads.sign(
      `tracks/${trackId}/audio`,
    );
  }

  async registerUploadedAudio(
    trackId: UUID,
    dto: RegisterAudioDto,
    userId: UUID,
  ): Promise<AudioFile> {
    const track = await this.trackRepository.findOne({
      where: { id: trackId },
    });

    if (!track) {
      throw new NotFoundException("Track not found");
    }

    const storagePath = this.ownUpload(dto.secureUrl, dto.publicId, [
      `tracks/${trackId}/audio`,
      `releases/${track.releaseId}/audio`,
    ]);

    const previousAudioFiles = await this.audioFileRepository.find({
      where: { trackId },
    });

    for (const prev of previousAudioFiles) {
      if (prev.cloudinaryPublicId) {
        await this.cloudinaryAudioUploaderService.destroyAudio(
          prev.cloudinaryPublicId,
        );
      }
    }

    await this.audioFileRepository.delete({ trackId });

    const audioFile = this.audioFileRepository.create({
      trackId,
      fileType: AudioFileType.ORIGINAL,
      storagePath,
      cloudinaryPublicId: dto.publicId,
      fileSizeBytes: dto.bytes,
      // What the browser measured is not kept: the server reads the file.
      durationMs: dto.durationMs,
      channels: dto.channels ?? 2,
      originalFilename: dto.originalName,
      isPrimary: true,
      uploadedById: userId,
    });

    const nextTrackUpdate: Partial<Track> = {
      status: TrackStatus.DRAFT,
    };

    if (dto.durationMs) {
      nextTrackUpdate.durationMs = dto.durationMs;
    }

    await this.trackRepository.update(trackId, nextTrackUpdate);

    const saved = await this.audioFileRepository.save(audioFile);
    await this.pendingUploads.registered([dto.publicId]);
    await this.audioProbe.enqueue(saved.id);
    return saved;
  }

  /** A link to listen to one of this track's files (SEC-9). */
  async getAudioLink(trackId: UUID, audioFileId: UUID): Promise<{ path: string; expiresAt: string }> {
    const exists = await this.audioFileRepository.exist({ where: { id: audioFileId, trackId } });
    if (!exists) throw new NotFoundException("Audio file not found");
    return createAudioLink(audioFileId);
  }

  async deleteAudio(trackId: UUID, audioFileId: UUID): Promise<void> {
    const audioFile = await this.audioFileRepository.findOne({
      where: { id: audioFileId, trackId },
    });

    if (!audioFile) {
      throw new NotFoundException("Audio file not found");
    }

    const deletedPrimary = audioFile.isPrimary;

    if (audioFile.cloudinaryPublicId) {
      await this.cloudinaryAudioUploaderService.destroyAudio(
        audioFile.cloudinaryPublicId,
      );
    }

    await this.audioFileRepository.delete(audioFileId);

    if (deletedPrimary) {
      const latestAudioFile = await this.audioFileRepository.findOne({
        where: { trackId },
        order: { uploadedAt: "DESC" },
      });

      if (latestAudioFile) {
        latestAudioFile.isPrimary = true;
        await this.audioFileRepository.save(latestAudioFile);
      }
    }

    await this.trackRepository.update(trackId, {
      status: TrackStatus.DRAFT,
    });
  }

  /**
   * Derives a display artist name from track contributors.
   * Format: "Primary1, Primary2 feat. Featured1, Featured2"
   * Not stored on entity — computed on demand to maintain normalization.
   */
  async computeTrackDisplayArtistName(trackId: UUID): Promise<string> {
    const contributors = sortContributorsForDisplay(
      await this.trackContributorRepository.find({
        where: { trackId },
        relations: ["contributor"],
      }),
    );

    const primaryNames = contributors
      .filter((tc) => tc.role === ContributorRole.PRIMARY_ARTIST)
      .map((tc) => tc.contributor?.displayName || tc.contributor?.name || "")
      .filter(Boolean);

    const featuredNames = contributors
      .filter((tc) => tc.role === ContributorRole.FEATURED_ARTIST)
      .map((tc) => tc.contributor?.displayName || tc.contributor?.name || "")
      .filter(Boolean);

    let displayName = primaryNames.join(", ");

    if (featuredNames.length > 0) {
      displayName += ` feat. ${featuredNames.join(", ")}`;
    }

    return displayName;
  }
}
