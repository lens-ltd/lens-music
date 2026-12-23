import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import archiver = require('archiver');
import { createHash } from 'crypto';
import { createWriteStream } from 'fs';
import { mkdir, mkdtemp, open, rename, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import {
  AUDIO_FILE_TYPE_TO_DDEX_CODEC,
  AUDIO_FILE_TYPE_TO_DDEX_CONTAINER,
} from '../../../constants/ddex.constants';
import { errorText } from '../../../common/safe-log';
import { DeliveryType } from '../../../constants/delivery.constants';
import { AudioFile } from '../../../entities/audio-file.entity';
import {
  DdexErnGeneratorService,
  ErnReleaseData,
} from '../../ddex/ddex-ern-generator.service';
import { ErnAudioFile, ErnImageFile } from '../../ddex/interfaces/ern-context.interface';
import { isOwnCloudinaryUrl } from '../../tracks/track-audio.helpers';
import {
  DeliveryBlockedError,
  DeliveryContext,
} from '../adapters/delivery-adapter.interface';
import { PACKAGE_STORAGE, PackageStorage } from './package-storage';

const MAX_ASSET_BYTES = 2 * 1024 * 1024 * 1024;

const AUDIO_EXTENSION: Record<string, string> = {
  WAV: 'wav',
  FLAC: 'flac',
  MP3_320: 'mp3',
  MP3_128: 'mp3',
  AAC: 'm4a',
  OGG: 'ogg',
};

export interface BuiltPackage {
  messageId: string;
  batchId: string;
  /** Absent when a batch was sent and its copy could not be kept. */
  packageKey?: string;
  packageSizeBytes?: number;
  /** Paths inside the zip, in the order they were written. */
  entries: string[];
}

interface Downloaded {
  sizeBytes: number;
  sha256: string;
  md5: string;
}

/** `20261221T184500123`: sorts by time and is unique per build. */
export function batchIdFor(date: Date): string {
  return date.toISOString().replace(/[-:.Z]/g, '');
}

/** `<UPC>_<disc>_<track>.<ext>`, e.g. `0731234567898_01_003.wav`. */
export function resourceFileName(
  upc: string,
  discNumber: number,
  trackNumber: number,
  extension: string,
): string {
  return `${upc}_${String(discNumber).padStart(2, '0')}_${String(trackNumber).padStart(3, '0')}.${extension}`;
}

/** The primary master of a track: the one the artist uploaded for release. */
export function primaryAudioFile(files: AudioFile[] | undefined): AudioFile | undefined {
  const list = files ?? [];
  return list.find((file) => file.isPrimary) ?? list[0];
}

function imageKind(header: Buffer): { codec: string; extension: string } | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return { codec: 'JPEG', extension: 'jpg' };
  }
  if (header.length >= 8 && header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    return { codec: 'PNG', extension: 'png' };
  }
  return null;
}

/**
 * Builds the batch a DDEX recipient expects (section 4, A5) and keeps it as a
 * zip:
 *
 *   <batchId>/
 *     <UPC>/
 *       <UPC>.xml
 *       resources/
 *         <UPC>_01_001.wav
 *         <UPC>.jpg
 *     BatchComplete_<batchId>.xml     written last
 *
 * Every master and the cover are downloaded again and hashed on the way to
 * disk; a file that no longer matches the checksum stored at upload stops the
 * delivery. The message is built from the files as packaged and validated
 * before anything is zipped.
 */
@Injectable()
export class DdexPackageBuilder {
  private readonly logger = new Logger(DdexPackageBuilder.name);

  constructor(
    private readonly generator: DdexErnGeneratorService,
    private readonly config: ConfigService,
    @Inject(PACKAGE_STORAGE) private readonly storage: PackageStorage,
  ) {}

  /**
   * `send` gets the folder and the files in it, in order, once the batch is
   * complete. When it fails nothing is kept.
   */
  async build(
    ctx: DeliveryContext,
    data: ErnReleaseData,
    now = new Date(),
    send?: (folder: string, entries: string[]) => Promise<void>,
  ): Promise<BuiltPackage> {
    const { delivery, partner } = ctx;
    const upc = data.release.upc as string;
    const batchId = batchIdFor(now);
    const messageId = `LENS-${delivery.id}-${delivery.attempt}`;
    const withFiles = delivery.type !== DeliveryType.TAKEDOWN;
    const hashAlgorithm = partner.config?.batchProfile?.hashAlgorithm ?? 'MD5';
    const withManifest = partner.config?.batchProfile?.manifest !== false;

    const workspace = await mkdtemp(join(tmpdir(), 'lens-package-'));
    try {
      const releaseDirectory = join(workspace, batchId, upc);
      const resources = join(releaseDirectory, 'resources');
      await mkdir(withFiles ? resources : releaseDirectory, { recursive: true });
      const entries: string[] = [];

      const audioFiles = new Map<string, ErnAudioFile>();
      let coverFile: ErnImageFile | undefined;
      if (withFiles) {
        for (const track of data.tracks) {
          const stored = primaryAudioFile(track.audioFiles);
          const url = ctx.assets.audioUrl(track.id);
          if (!stored || !url) {
            throw new DeliveryBlockedError('A track has no audio file', 'packaging', [
              `"${track.title}" has no audio file`,
            ]);
          }
          if (!stored.checksumSha256) {
            throw new DeliveryBlockedError(
              'An audio file has not been checked by the server yet',
              'packaging',
              [`"${track.title}" has no stored checksum; wait for the audio check to finish`],
            );
          }
          const extension = AUDIO_EXTENSION[stored.fileType] ?? 'bin';
          const name = resourceFileName(upc, track.discNumber ?? 1, track.trackNumber ?? 1, extension);
          const downloaded = await this.download(url, join(resources, name));
          if (downloaded.sha256 !== stored.checksumSha256) {
            throw new DeliveryBlockedError(
              'An audio file no longer matches its checksum',
              'packaging',
              [
                `"${track.title}": stored ${stored.checksumSha256}, downloaded ${downloaded.sha256}`,
              ],
            );
          }
          entries.push(`${batchId}/${upc}/resources/${name}`);
          audioFiles.set(track.id, {
            uri: `resources/${name}`,
            sizeBytes: downloaded.sizeBytes,
            hashAlgorithm,
            hash: hashAlgorithm === 'MD5' ? downloaded.md5 : downloaded.sha256,
            codec: AUDIO_FILE_TYPE_TO_DDEX_CODEC[stored.fileType] ?? 'Unknown',
            container: AUDIO_FILE_TYPE_TO_DDEX_CONTAINER[stored.fileType],
            sampleRateHz: stored.sampleRate,
            bitDepth: stored.bitDepth,
            channels: stored.channels,
          });
        }

        const coverUrl = ctx.assets.coverUrl();
        if (!coverUrl) {
          throw new DeliveryBlockedError('The release has no cover art', 'packaging');
        }
        const temporary = join(resources, `${upc}.cover`);
        const downloaded = await this.download(coverUrl, temporary);
        const stored = data.release.coverArtChecksumSha256;
        if (stored && stored !== downloaded.sha256) {
          throw new DeliveryBlockedError('The cover no longer matches its checksum', 'packaging', [
            `stored ${stored}, downloaded ${downloaded.sha256}`,
          ]);
        }
        const kind = await this.imageKindOf(temporary);
        if (!kind) {
          throw new DeliveryBlockedError('The cover is not a JPEG or PNG file', 'packaging');
        }
        const name = `${upc}.${kind.extension}`;
        await rename(temporary, join(resources, name));
        entries.push(`${batchId}/${upc}/resources/${name}`);
        coverFile = {
          uri: `resources/${name}`,
          sizeBytes: downloaded.sizeBytes,
          hashAlgorithm,
          hash: hashAlgorithm === 'MD5' ? downloaded.md5 : downloaded.sha256,
          codec: kind.codec,
          width: data.release.coverArtWidth,
          height: data.release.coverArtHeight,
        };
      }

      const { xml } = await this.generator.build({
        data,
        partner,
        deals: ctx.deals,
        type: delivery.type,
        messageId,
        takedownDate: delivery.type === DeliveryType.TAKEDOWN ? now.toISOString().slice(0, 10) : undefined,
        audioFiles,
        coverFile,
        now,
      });
      await writeFile(join(releaseDirectory, `${upc}.xml`), xml, 'utf8');
      entries.push(`${batchId}/${upc}/${upc}.xml`);

      if (withManifest) {
        // The arrival of this file tells the recipient the batch is complete.
        const manifest = `BatchComplete_${batchId}.xml`;
        await writeFile(join(workspace, batchId, manifest), '');
        entries.push(`${batchId}/${manifest}`);
      }

      const zipPath = join(workspace, `${batchId}.zip`);
      await this.zip(workspace, entries, zipPath);
      if (send) await send(workspace, entries);
      const saved = await this.storage
        .save(`deliveries/${delivery.id}/${delivery.attempt}/${batchId}.zip`, zipPath)
        .catch((error) => {
          if (!send) throw error;
          // The partner has it. Failing now would only send it again.
          this.logger.error(`Could not keep the package of a sent batch: ${errorText(error)}`);
          return undefined;
        });
      this.logger.log(`Built batch ${batchId} (${entries.length} files)`);
      return {
        messageId,
        batchId,
        packageKey: saved?.key,
        packageSizeBytes: saved?.sizeBytes,
        entries,
      };
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  }

  /** Streams a master or the cover to disk, hashing it on the way. */
  private async download(url: string, path: string): Promise<Downloaded> {
    if (!isOwnCloudinaryUrl(url, this.config.get<string>('CLOUDINARY_CLOUD_NAME'))) {
      throw new DeliveryBlockedError('A file is not in Lens storage', 'packaging', [url.split('?')[0].replace(/\/s--[\w-]+--/, '')]);
    }
    const response = await fetch(url, { redirect: 'error' });
    if (!response.ok || !response.body) {
      throw new Error(`Could not fetch a file for the package (HTTP ${response.status})`);
    }
    const sha256 = createHash('sha256');
    const md5 = createHash('md5');
    let sizeBytes = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        sizeBytes += chunk.length;
        if (sizeBytes > MAX_ASSET_BYTES) {
          done(new Error('A file for the package is larger than 2 GB'));
          return;
        }
        sha256.update(chunk);
        md5.update(chunk);
        done(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body as never), meter, createWriteStream(path));
    return { sizeBytes, sha256: sha256.digest('hex'), md5: md5.digest('hex') };
  }

  private async imageKindOf(path: string): Promise<{ codec: string; extension: string } | null> {
    const handle = await open(path, 'r');
    try {
      const header = Buffer.alloc(8);
      await handle.read(header, 0, 8, 0);
      return imageKind(header);
    } finally {
      await handle.close();
    }
  }

  /** Audio is already compressed or must stay bit-exact: store, do not deflate. */
  private async zip(root: string, entries: string[], target: string): Promise<void> {
    const archive = archiver('zip', { store: true });
    const output = createWriteStream(target);
    const finished = new Promise<void>((resolve, reject) => {
      output.on('close', () => resolve());
      output.on('error', reject);
      archive.on('error', reject);
    });
    archive.pipe(output);
    for (const entry of entries) {
      archive.file(join(root, entry), { name: entry });
    }
    await archive.finalize();
    await finished;
  }
}
