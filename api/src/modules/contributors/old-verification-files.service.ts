import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VerificationFile } from '../../entities/verification-file.entity';
import { describeError, JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { PrivateFilesService } from '../uploads/private-files.service';

export const REMOVE_VERIFICATION_FILES_JOB = 'verification.remove-files';
export const KEEP_VERIFICATION_FILE_DAYS = 90;
const BATCH = 200;

/** Deletes evidence documents 90 days after the decision, or after the contributor was deleted (VER-1). */
@Injectable()
export class OldVerificationFilesService implements OnModuleInit {
  private readonly logger = new Logger(OldVerificationFilesService.name);

  constructor(
    @InjectRepository(VerificationFile) private readonly files: Repository<VerificationFile>,
    private readonly storage: PrivateFilesService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(REMOVE_VERIFICATION_FILES_JOB, '20 3 * * *', () => this.removeOld());
  }

  async removeOld(): Promise<void> {
    const old = await this.files
      .createQueryBuilder('file')
      .innerJoin('file.request', 'request')
      // Through the table: a deleted contributor is left out of an entity join.
      .innerJoin('contributors', 'contributor', 'contributor.id = request.contributor_id')
      .where(`least(request.reviewed_at, contributor.deleted_at) < now() - make_interval(days => :days)`, {
        days: KEEP_VERIFICATION_FILE_DAYS,
      })
      .orderBy('file.created_at', 'ASC')
      .limit(BATCH)
      .getMany();
    for (const { id, storageKey } of old) {
      try {
        await this.storage.remove(storageKey);
        await this.files.delete(id);
      } catch (error) {
        // It keeps its row, so tomorrow's run tries again.
        this.logger.warn(`Could not remove verification file ${id}: ${describeError(error)}`);
      }
    }
  }
}
