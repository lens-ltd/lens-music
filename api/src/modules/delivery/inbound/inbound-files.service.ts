import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { errorText } from '../../../common/safe-log';
import { DeliveryEventSource } from '../../../constants/delivery.constants';
import { DeliveryPartner } from '../../../entities/delivery-partner.entity';
import { InboundFileStatus, PartnerInboundFile } from '../../../entities/partner-inbound-file.entity';
import { UUID } from '../../../types/common.types';
import { JOB_QUEUE, JobQueue } from '../../queue/job-queue';
import { AdapterRegistry } from '../adapters/adapter.registry';
import { DeliveryBlockedError } from '../adapters/delivery-adapter.interface';
import { DeliveryStatusService } from '../delivery-status.service';

export const FETCH_INBOUND_JOB = 'inbound.fetch';

/**
 * Collects what partners send back (DDEX-10). Each file is kept as it came
 * before anything reads it, so a file that arrives before its reader exists,
 * or that the reader got wrong, can still be read later.
 */
@Injectable()
export class InboundFilesService implements OnModuleInit {
  private readonly logger = new Logger(InboundFilesService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly registry: AdapterRegistry,
    private readonly statuses: DeliveryStatusService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(FETCH_INBOUND_JOB, '*/15 * * * *', () => this.run());
  }

  /** One partner that cannot be reached does not hold up the others. */
  async run(): Promise<void> {
    const partners = await this.dataSource
      .getRepository(DeliveryPartner)
      .find({ where: { isActive: true }, order: { slug: 'ASC' } });
    for (const partner of partners) {
      try {
        await this.fetch(partner);
        await this.readWaiting(partner);
      } catch (error) {
        const details = error instanceof DeliveryBlockedError ? `: ${error.details.join('; ')}` : '';
        this.logger.error(`Files of partner ${partner.slug} not collected: ${errorText(error)}${details}`);
      }
    }
  }

  private async fetch(partner: DeliveryPartner): Promise<void> {
    if (!partner.config?.ackPath || !this.registry.supports(partner)) return;
    const adapter = this.registry.resolve(partner);
    if (!adapter.fetchInbound) return;
    const files = this.dataSource.getRepository(PartnerInboundFile);
    const known = new Set(
      (
        await files.find({
          where: { partnerId: partner.id },
          select: ['name', 'sizeBytes', 'modifiedAt'],
        })
      ).map((file) => `${file.name}|${file.sizeBytes}|${file.modifiedAt}`),
    );
    await adapter.fetchInbound(
      partner,
      ({ name, sizeBytes, modifiedAt }) => known.has(`${name}|${sizeBytes}|${modifiedAt}`),
      async ({ name, content, sizeBytes, modifiedAt }) => {
        await files
          .createQueryBuilder()
          .insert()
          .values({
            partnerId: partner.id,
            name,
            content,
            sizeBytes,
            modifiedAt,
            sha256: createHash('sha256').update(content).digest('hex'),
          })
          // Touched on their side but the same: nothing new to read.
          .orUpdate(['modified_at'], ['partner_id', 'name', 'sha256'])
          .execute();
      },
    );
  }

  private async readWaiting(partner: DeliveryPartner): Promise<void> {
    const parser = this.registry.inboundParser(partner);
    if (!parser) return;
    const waiting = await this.dataSource.getRepository(PartnerInboundFile).find({
      where: { partnerId: partner.id, status: InboundFileStatus.RECEIVED },
      order: { modifiedAt: 'ASC', name: 'ASC' },
      select: ['id'],
      take: 200,
    });
    for (const { id } of waiting) await this.read(id, partner);
  }

  /** What a file says and the mark that it was read are saved together, or not at all. */
  private async read(id: UUID, partner: DeliveryPartner): Promise<void> {
    const parser = this.registry.inboundParser(partner);
    const files = this.dataSource.getRepository(PartnerInboundFile);
    try {
      await this.dataSource.transaction(async (manager) => {
        const file = await manager
          .getRepository(PartnerInboundFile)
          .createQueryBuilder('file')
          .addSelect('file.content')
          .setLock('pessimistic_write')
          .where('file.id = :id AND file.status = :status', {
            id,
            status: InboundFileStatus.RECEIVED,
          })
          .getOne();
        if (!file || !parser) return;
        const updates = parser.parse({ name: file.name, content: file.content });
        await this.statuses.applyWithin(
          manager,
          updates.map((update) => ({
            ...update,
            raw: { fileId: file.id, fileName: file.name, message: update.raw },
          })),
          DeliveryEventSource.ACK_FILE,
          { partnerId: partner.id },
        );
        await manager
          .getRepository(PartnerInboundFile)
          .update(file.id, { status: InboundFileStatus.APPLIED });
      });
    } catch (error) {
      this.logger.error(`File ${id} of partner ${partner.slug} could not be read: ${errorText(error)}`);
      await files.update(id, {
        status: InboundFileStatus.UNREADABLE,
        error: errorText(error).slice(0, 1000),
      });
    }
  }
}
