import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../../entities/audit-log.entity';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';
import { errorText } from '../../common/safe-log';

export type AuditEntry = Pick<
  AuditLog,
  'actorId' | 'actorEmail' | 'action' | 'method' | 'route' | 'entityType' | 'entityId' | 'changes' | 'params' | 'ip'
>;

export interface AuditQuery {
  page: number;
  size: number;
  actorId?: string;
  entityType?: string;
  entityId?: string;
  action?: string;
  from?: Date;
  to?: Date;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly repository: Repository<AuditLog>,
  ) {}

  /** Never throws: a failed audit write is logged and the request still answers. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.repository.save(this.repository.create(entry));
    } catch (error) {
      this.logger.error(
        `Audit entry for ${entry.action} was not written: ${errorText(error)}`,
      );
    }
  }

  /** Newest first, with the actor's current name where the account still exists. */
  async list(query: AuditQuery) {
    const { take, skip } = getPagination({ page: query.page, size: query.size });
    const builder = this.repository
      .createQueryBuilder('log')
      .leftJoin('user', 'actor', 'actor.id = log.actor_id')
      .select('log')
      .addSelect('actor.name', 'actorName')
      .orderBy('log.createdAt', 'DESC')
      .take(take)
      .skip(skip);
    if (query.actorId) builder.andWhere('log.actorId = :actorId', { actorId: query.actorId });
    if (query.entityType) builder.andWhere('log.entityType = :entityType', { entityType: query.entityType });
    if (query.entityId) builder.andWhere('log.entityId = :entityId', { entityId: query.entityId });
    if (query.action) builder.andWhere('log.action ILIKE :action', { action: `%${query.action}%` });
    if (query.from) builder.andWhere('log.createdAt >= :from', { from: query.from });
    if (query.to) builder.andWhere('log.createdAt <= :to', { to: query.to });

    const [{ entities, raw }, count] = await Promise.all([
      builder.getRawAndEntities(),
      builder.getCount(),
    ]);
    const rows = entities.map((entity, index) => ({
      ...entity,
      actorName: (raw[index]?.actorName as string | null) ?? null,
    }));
    return getPagingData({ data: [rows, count], page: query.page, size: query.size });
  }
}
