import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { Observable, from, mergeMap } from 'rxjs';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { canInWorkspace } from '../../common/workspace-scope';
import { PERMISSIONS } from '../../constants/permission.constants';
import { Contributor } from '../../entities/contributor.entity';
import { Label } from '../../entities/label.entity';

type OwnedRecord = Contributor | Label;

const isOwnedRecord = (value: unknown): value is OwnedRecord =>
  value instanceof Contributor || value instanceof Label;

/** What anyone may see of a contributor or label that belongs to another workspace. */
const publicPart = (record: OwnedRecord): object =>
  record instanceof Contributor
    ? {
        id: record.id,
        name: record.name,
        displayName: record.displayName,
        type: record.type,
        verificationStatus: record.verificationStatus,
        isForeign: true,
      }
    : { id: record.id, name: record.name, isForeign: true };

const isPlainContainer = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !(value instanceof Date) &&
  !Buffer.isBuffer(value) &&
  typeof (value as { pipe?: unknown }).pipe !== 'function';

/**
 * A credit can name a contributor of another workspace, so releases, tracks
 * and rights carry records their reader does not own. This reduces those to
 * their name and type in every response (RBAC-9), rather than trusting each
 * query to remember it.
 */
@Injectable()
export class ForeignRecordInterceptor implements NestInterceptor {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const user = context.switchToHttp().getRequest().user as AuthUser | undefined;
    return next.handle().pipe(mergeMap((body) => from(this.reduce(body, user))));
  }

  private async reduce(body: unknown, user?: AuthUser): Promise<unknown> {
    if (user?.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS)) return body;

    const foreign = new Set<OwnedRecord>();
    this.walk(body, new Set(), (record) => {
      // A query that picked a label's fields (the user page) already chose what to show.
      if (record instanceof Label && !record.workspaceId) return;
      if (!canInWorkspace(user, record.workspaceId, 'VIEW')) foreign.add(record);
    });
    if (foreign.size === 0) return body;

    // Someone assigned to manage a contributor reads it like its own workspace does.
    const contributorIds = [...foreign]
      .filter((record) => record instanceof Contributor)
      .map((record) => record.id);
    if (user && contributorIds.length > 0) {
      const managed: Array<{ id: string }> = await this.dataSource.query(
        `SELECT "contributor_id" AS "id" FROM "contributor_managers"
         WHERE "user_id" = $1 AND "contributor_id" = ANY($2::uuid[])`,
        [user.id, contributorIds],
      );
      const ids = new Set(managed.map((row) => row.id));
      for (const record of foreign) {
        if (record instanceof Contributor && ids.has(record.id)) foreign.delete(record);
      }
    }
    return this.replace(body, foreign, new Map());
  }

  private walk(value: unknown, seen: Set<unknown>, visit: (record: OwnedRecord) => void): void {
    if (!isPlainContainer(value) || seen.has(value)) return;
    seen.add(value);
    if (isOwnedRecord(value)) visit(value);
    for (const child of Object.values(value)) this.walk(child, seen, visit);
  }

  private replace(value: unknown, foreign: Set<OwnedRecord>, done: Map<unknown, unknown>): unknown {
    if (!isPlainContainer(value)) return value;
    if (done.has(value)) return done.get(value);
    if (isOwnedRecord(value) && foreign.has(value)) {
      const reduced = publicPart(value);
      done.set(value, reduced);
      return reduced;
    }
    // Entities are changed in place, so class getters and dates stay as they are.
    done.set(value, value);
    for (const [key, child] of Object.entries(value)) {
      if (isPlainContainer(child)) value[key] = this.replace(child, foreign, done);
    }
    return value;
  }
}

export const FOREIGN_RECORD_INTERCEPTOR = {
  provide: APP_INTERCEPTOR,
  useClass: ForeignRecordInterceptor,
};
