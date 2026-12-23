import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { AudioFile } from '../../entities/audio-file.entity';
import { Track } from '../../entities/track.entity';
import { UUID } from '../../types/common.types';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { CloudinaryAudioUploaderService } from '../uploads/cloudinary-audio-uploader.service';

export const REMOVE_DELETED_AUDIO_JOB = 'audio.remove-deleted';
export const KEEP_DELETED_AUDIO_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Removes a deleted track's audio from storage 30 days later, unless the track is back (SEC-16). */
@Injectable()
export class DeletedAudioService implements OnModuleInit {
  constructor(
    @InjectRepository(Track) private readonly tracks: Repository<Track>,
    @InjectRepository(AudioFile) private readonly audioFiles: Repository<AudioFile>,
    private readonly storage: CloudinaryAudioUploaderService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.register<{ trackId: UUID }>(REMOVE_DELETED_AUDIO_JOB, ({ trackId }) => this.remove(trackId));
  }

  async schedule(trackId: UUID): Promise<void> {
    await this.queue.enqueue(
      REMOVE_DELETED_AUDIO_JOB,
      { trackId },
      { delaySeconds: (KEEP_DELETED_AUDIO_DAYS * DAY_MS) / 1000 },
    );
  }

  async remove(trackId: UUID): Promise<void> {
    const track = await this.tracks.findOne({ where: { id: trackId }, withDeleted: true, select: ['id', 'deletedAt'] });
    // Restored, or restored and deleted again: that delete queued its own job.
    // An hour's slack, so clocks that differ a little do not lose the job.
    const due = Date.now() - KEEP_DELETED_AUDIO_DAYS * DAY_MS + 60 * 60 * 1000;
    if (!track?.deletedAt || track.deletedAt.getTime() > due) return;

    for (const file of await this.audioFiles.find({ where: { trackId } })) {
      // A change to a live release names the same file as the release does.
      const isShared = await this.audioFiles.exist({ where: { cloudinaryPublicId: file.cloudinaryPublicId, trackId: Not(trackId) } });
      if (file.cloudinaryPublicId && !isShared) await this.storage.removeAudio(file.cloudinaryPublicId);
      await this.audioFiles.delete(file.id);
    }
  }
}
