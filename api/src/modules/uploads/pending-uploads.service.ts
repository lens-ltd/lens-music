import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, LessThan, Repository } from 'typeorm';
import { AudioFile } from '../../entities/audio-file.entity';
import { PendingUpload } from '../../entities/pending-upload.entity';
import { describeError, JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { CloudinaryAudioUploaderService, UploadSignatureResult } from './cloudinary-audio-uploader.service';

export const REMOVE_UNUSED_UPLOADS_JOB = 'uploads.remove-unused';
const KEEP_HOURS = 24;
const BATCH = 200;

/** Signs direct uploads, and removes the ones nobody registered within a day (SEC-5). */
@Injectable()
export class PendingUploadsService implements OnModuleInit {
  private readonly logger = new Logger(PendingUploadsService.name);

  constructor(
    @InjectRepository(PendingUpload) private readonly pending: Repository<PendingUpload>,
    @InjectRepository(AudioFile) private readonly audioFiles: Repository<AudioFile>,
    private readonly storage: CloudinaryAudioUploaderService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(REMOVE_UNUSED_UPLOADS_JOB, '20 2 * * *', () => this.removeUnused());
  }

  /** The server names the file, so an upload can never land on another one. */
  async sign(folder: string): Promise<UploadSignatureResult> {
    const signature = this.storage.signUpload(`${folder}/${randomUUID()}`);
    await this.pending.insert({ publicId: signature.params.public_id });
    return signature;
  }

  async registered(publicIds: string[]): Promise<void> {
    if (publicIds.length > 0) await this.pending.delete({ publicId: In(publicIds) });
  }

  async removeUnused(now = new Date()): Promise<void> {
    const old = await this.pending.find({
      where: { createdAt: LessThan(new Date(now.getTime() - KEEP_HOURS * 60 * 60 * 1000)) },
      order: { createdAt: 'ASC' },
      take: BATCH,
    });
    for (const { publicId } of old) {
      try {
        const isUsed = await this.audioFiles.exist({ where: { cloudinaryPublicId: publicId } });
        if (!isUsed) await this.storage.removeAudio(publicId);
        await this.pending.delete({ publicId });
      } catch (error) {
        // It stays in the table, so tomorrow's run tries again.
        this.logger.warn(`Could not remove an unused upload: ${describeError(error)}`);
      }
    }
  }
}
