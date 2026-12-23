import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { errorText } from '../../common/safe-log';
import { SecurityEvent, SecurityEventKind } from '../../entities/security-event.entity';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';

export type NewSecurityEvent = Pick<SecurityEvent, 'kind'> &
  Partial<Pick<SecurityEvent, 'actorId' | 'subjectId' | 'emailHash' | 'ip' | 'details'>>;

export interface SecurityEventsQuery {
  page: number;
  size: number;
  kind?: SecurityEventKind;
  from?: Date;
  to?: Date;
}

@Injectable()
export class SecurityEventsService {
  private readonly logger = new Logger(SecurityEventsService.name);

  constructor(@InjectRepository(SecurityEvent) private readonly events: Repository<SecurityEvent>) {}

  /**
   * Never throws: the request it is about answers either way. With
   * `onceInMinutes`, the same thing by the same caller is written once in that
   * time, so a page that keeps asking does not fill the table.
   */
  async record(event: NewSecurityEvent, onceInMinutes = 0): Promise<void> {
    const { kind, actorId = null, subjectId = null, emailHash = null, details = null } = event;
    const ip = event.ip?.slice(0, 64) ?? null;
    try {
      await this.events.query(
        `INSERT INTO "security_events" ("kind", "actor_id", "subject_id", "email_hash", "ip", "details")
         SELECT $1::varchar, $2::uuid, $3::uuid, $4::varchar, $5::varchar, $6::jsonb
          WHERE $7::int = 0 OR NOT EXISTS (
            SELECT 1 FROM "security_events" e
             WHERE e."kind" = $1 AND e."created_at" > now() - make_interval(mins => $7::int)
               AND e."actor_id" IS NOT DISTINCT FROM $2::uuid AND e."email_hash" IS NOT DISTINCT FROM $4::varchar
               AND ($2::uuid IS NOT NULL OR $4::varchar IS NOT NULL OR e."ip" IS NOT DISTINCT FROM $5::varchar)
               AND e."details" IS NOT DISTINCT FROM $6::jsonb)`,
        [kind, actorId, subjectId, emailHash, ip, details && JSON.stringify(details), onceInMinutes],
      );
    } catch (error) {
      this.logger.error(`Security event ${kind} was not written: ${errorText(error)}`);
    }
  }

  /** Newest first, with the names of the accounts that still exist. */
  async list({ page, size, kind, from, to }: SecurityEventsQuery) {
    const { take, skip } = getPagination({ page, size });
    const where = `($1::varchar IS NULL OR e."kind" = $1) AND ($2::timestamptz IS NULL OR e."created_at" >= $2)
      AND ($3::timestamptz IS NULL OR e."created_at" <= $3)`;
    const filters = [kind ?? null, from ?? null, to ?? null];
    const [rows, [{ count }]] = await Promise.all([
      this.events.query(
        `SELECT e."id", e."created_at" AS "createdAt", e."kind", e."ip", e."details",
           CASE WHEN a."id" IS NULL THEN NULL ELSE json_build_object('id', a."id", 'name', a."name") END AS "actor",
           CASE WHEN s."id" IS NULL THEN NULL ELSE json_build_object('id', s."id", 'name', s."name") END AS "subject"
         FROM "security_events" e
         LEFT JOIN "user" a ON a."id" = e."actor_id" LEFT JOIN "user" s ON s."id" = e."subject_id"
         WHERE ${where} ORDER BY e."created_at" DESC, e."id" LIMIT $4 OFFSET $5`,
        [...filters, take, skip],
      ),
      this.events.query(`SELECT count(*)::int AS "count" FROM "security_events" e WHERE ${where}`, filters),
    ]);
    return getPagingData({ data: [rows, count], page, size });
  }
}
