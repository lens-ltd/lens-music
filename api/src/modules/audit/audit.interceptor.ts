import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { from, Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { AuditService } from './audit.service';
import { AuditSnapshotService, diffSnapshots } from './audit-snapshot.service';
import { AUDITED_KEY, AuditedOptions, NOT_AUDITED_KEY } from './audited.decorator';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** `RolesController` + `setRolePermissions` -> `roles.setRolePermissions`. */
const actionName = (controller: string, handler: string): string => {
  const area = controller.replace(/Controller$/, '');
  return `${area.charAt(0).toLowerCase()}${area.slice(1)}.${handler}`;
};

/** `release-contributors` -> `release-contributor`: what the route is about. */
const entityFromRoute = (route: string): string | null => {
  const first = route.split('/').find((part) => part && !part.startsWith(':'));
  return first ? first.replace(/ies$/, 'y').replace(/s$/, '') : null;
};

/**
 * Writes one audit entry for every request that changes something and
 * succeeds (RBAC-10): who, what, on which thing, from where. An endpoint
 * marked `@Audited` also gets the state before and after. Request bodies are
 * never stored, so no password, token or personal detail can reach the log.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
    private readonly snapshots: AuditSnapshotService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<Request & { user?: { id?: string; email?: string } }>();
    if (!MUTATING.has(request.method)) return next.handle();

    const controller = context.getClass();
    const handler = context.getHandler();
    const audited = this.reflector.get<AuditedOptions | undefined>(AUDITED_KEY, handler);
    if (this.reflector.get<boolean>(NOT_AUDITED_KEY, handler)) return next.handle();
    // No route has a secret in its address; this keeps it so for the log if one ever does.
    const { token: _token, ...params } = request.params as Record<string, string>;
    const route = [Reflect.getMetadata(PATH_METADATA, controller), Reflect.getMetadata(PATH_METADATA, handler)]
      .filter((part) => part && part !== '/')
      .join('/');
    const knownId = audited ? params[audited.idParam ?? 'id'] : undefined;

    const before = audited ? this.snapshots.load(audited.entity, knownId).catch(() => null) : Promise.resolve(null);

    return from(before).pipe(
      mergeMap((stateBefore) =>
        next.handle().pipe(
          mergeMap(async (body: unknown) => {
            const data = (body as { data?: { id?: string; user?: { id?: string; email?: string } } } | undefined)?.data;
            // A create has no id in the route: it is the id of what came back.
            const entityId = knownId ?? (audited && typeof data?.id === 'string' ? data.id : undefined);
            const stateAfter = audited
              ? await this.snapshots.load(audited.entity, entityId).catch(() => null)
              : null;
            await this.audit.record({
              // Signing in or completing an invitation has no session yet: the actor is the account it returned.
              actorId: request.user?.id ?? data?.user?.id ?? null,
              actorEmail: request.user?.email ?? data?.user?.email ?? null,
              action: actionName(controller.name, handler.name),
              method: request.method,
              route,
              entityType: audited?.entity ?? entityFromRoute(route),
              entityId:
                entityId ??
                params.id ??
                Object.entries(params).find(([name]) => name.endsWith('Id'))?.[1] ??
                (typeof data?.id === 'string' ? data.id : null),
              changes: audited ? diffSnapshots(stateBefore, stateAfter) : null,
              params: Object.keys(params).length > 0 ? params : null,
              // Already limited to the proxies we trust, see `app.setup.ts`.
              ip: request.ip?.slice(0, 64) ?? null,
            });
            return body;
          }),
        ),
      ),
    );
  }
}
