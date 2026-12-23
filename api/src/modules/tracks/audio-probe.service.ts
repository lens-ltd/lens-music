import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { createWriteStream } from 'fs';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { Repository } from 'typeorm';
import { AudioFile } from '../../entities/audio-file.entity';
import { Track } from '../../entities/track.entity';
import { UUID } from '../../types/common.types';
import { describeError, JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { audioReadUrl } from '../uploads/audio-location';
import { MAX_MASTER_BYTES } from '../uploads/upload-limits';
import { audioTypeFromContainer, isOwnCloudinaryUrl } from './track-audio.helpers';

export const AUDIO_PROBE_JOB = 'audio.probe';

interface ProbedFormat {
  container?: string;
  codec?: string;
  sampleRate?: number;
  bitsPerSample?: number;
  numberOfChannels?: number;
  duration?: number;
}

/** `music-metadata` ships as an ES module only; it is loaded when first needed. */
function loadParser(): {
  parseFile: (
    path: string,
    options?: { duration?: boolean },
  ) => Promise<{ format: ProbedFormat }>;
} {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('music-metadata');
}

const whole = (value?: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : undefined;

export interface AudioFacts {
  checksumSha256: string;
  checksumMd5: string;
  fileSizeBytes: number;
  format: ProbedFormat;
}

/**
 * Reads an uploaded master on the server (WIZ-33): the checksums, duration,
 * sample rate and bit depth stored for a file are what the server measured,
 * never what the browser reported.
 */
@Injectable()
export class AudioProbeService implements OnModuleInit {
  private readonly logger = new Logger(AudioProbeService.name);

  constructor(
    @InjectRepository(AudioFile)
    private readonly audioFiles: Repository<AudioFile>,
    @InjectRepository(Track)
    private readonly tracks: Repository<Track>,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.register<{ audioFileId: UUID }>(AUDIO_PROBE_JOB, (payload) =>
      this.probe(payload.audioFileId),
    );
  }

  async enqueue(audioFileId: UUID): Promise<void> {
    await this.queue.enqueue(AUDIO_PROBE_JOB, { audioFileId });
  }

  /**
   * A file that cannot be fetched throws, so the queue tries again. A file
   * that was fetched and is not audio is final: the error is stored for the
   * artist to see.
   */
  async probe(audioFileId: UUID): Promise<void> {
    const audioFile = await this.audioFiles.findOne({ where: { id: audioFileId } });
    // Replaced or deleted since the job was queued.
    if (!audioFile) return;

    if (!isOwnCloudinaryUrl(audioFile.storagePath, process.env.CLOUDINARY_CLOUD_NAME)) {
      await this.audioFiles.update(audioFileId, {
        probedAt: new Date(),
        probeError: 'The file is not in Lens storage',
      });
      return;
    }

    const directory = await mkdtemp(join(tmpdir(), 'lens-probe-'));
    const path = join(directory, 'audio');
    try {
      const downloaded = await this.download(audioReadUrl(audioFile.storagePath), path);
      let format: ProbedFormat;
      try {
        format = (await loadParser().parseFile(path, { duration: true })).format;
      } catch (error) {
        await this.audioFiles.update(audioFileId, {
          ...downloaded,
          probedAt: new Date(),
          probeError: `Not a readable audio file: ${describeError(error)}`.slice(0, 500),
        });
        return;
      }
      await this.store(audioFile, { ...downloaded, format });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async store(audioFile: AudioFile, facts: AudioFacts): Promise<void> {
    const { format } = facts;
    const sampleRate = whole(format.sampleRate);
    const bitDepth = whole(format.bitsPerSample);
    const durationMs = whole((format.duration ?? 0) * 1000);
    const unreadable = !sampleRate || !durationMs;

    await this.audioFiles.update(audioFile.id, {
      checksumSha256: facts.checksumSha256,
      checksumMd5: facts.checksumMd5,
      fileSizeBytes: facts.fileSizeBytes,
      fileType: audioTypeFromContainer(format.container, format.codec),
      sampleRate,
      // Lossy formats have no bit depth; the lossless rule reports those.
      bitDepth,
      channels: whole(format.numberOfChannels) ?? audioFile.channels ?? 2,
      durationMs,
      probedAt: new Date(),
      probeError: unreadable ? 'Not a readable audio file' : (null as never),
    });
    if (durationMs && audioFile.isPrimary) {
      await this.tracks.update(audioFile.trackId, { durationMs });
    }
  }

  /** Streams the file to disk, hashing it on the way. */
  private async download(
    url: string,
    path: string,
  ): Promise<Pick<AudioFacts, 'checksumSha256' | 'checksumMd5' | 'fileSizeBytes'>> {
    const response = await fetch(url, { redirect: 'error' });
    if (!response.ok || !response.body) {
      throw new Error(`Could not fetch the audio file (HTTP ${response.status})`);
    }
    const sha256 = createHash('sha256');
    const md5 = createHash('md5');
    let bytes = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        bytes += chunk.length;
        if (bytes > MAX_MASTER_BYTES) {
          done(new Error('The audio file is larger than 2 GB'));
          return;
        }
        sha256.update(chunk);
        md5.update(chunk);
        done(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body as never),
      meter,
      createWriteStream(path),
    );
    this.logger.log(`Probed ${bytes} bytes`);
    return {
      checksumSha256: sha256.digest('hex'),
      checksumMd5: md5.digest('hex'),
      fileSizeBytes: bytes,
    };
  }
}
