import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DeliveryStatus } from '../../../constants/delivery.constants';
import { Delivery } from '../../../entities/delivery.entity';
import { describeError, JOB_QUEUE, JobQueue } from '../../queue/job-queue';
import { PACKAGE_STORAGE, PackageStorage } from './package-storage';

export const REMOVE_OLD_PACKAGES_JOB = 'packages.remove-old';
export const KEEP_PACKAGE_DAYS = 90;
const BATCH = 200;

/** Removes built packages after 90 days (DLV-10). One still being built or waiting to be uploaded stays. */
@Injectable()
export class OldPackagesService implements OnModuleInit {
  private readonly logger = new Logger(OldPackagesService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(PACKAGE_STORAGE) private readonly storage: PackageStorage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(REMOVE_OLD_PACKAGES_JOB, '40 2 * * *', () => this.removeOld());
  }

  async removeOld(): Promise<void> {
    const deliveries = this.dataSource.getRepository(Delivery);
    const old = await deliveries
      .createQueryBuilder('delivery')
      .where('delivery.packageKey IS NOT NULL')
      .andWhere('delivery.status NOT IN (:...inUse)', {
        inUse: [DeliveryStatus.QUEUED, DeliveryStatus.BUILDING, DeliveryStatus.SENDING],
      })
      .andWhere(
        `(SELECT max(event.occurred_at) FROM delivery_events event
           WHERE event.delivery_id = delivery.id AND event.kind IN ('PACKAGE_READY', 'SENDING'))
         < now() - make_interval(days => :days)`,
        { days: KEEP_PACKAGE_DAYS },
      )
      .orderBy('delivery.createdAt', 'ASC')
      .take(BATCH)
      .getMany();
    for (const { id, packageKey } of old) {
      try {
        await this.storage.remove(packageKey as string);
        // Only if it is still that package: it may have been built again meanwhile.
        await deliveries.update({ id, packageKey }, { packageKey: null as never });
      } catch (error) {
        // It keeps its key, so tomorrow's run tries again.
        this.logger.warn(`Could not remove the package of delivery ${id}: ${describeError(error)}`);
      }
    }
  }
}
