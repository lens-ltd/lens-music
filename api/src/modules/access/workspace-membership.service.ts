import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { UUID } from '../../types/common.types';

/** Turns places held for an address into memberships. */
@Injectable()
export class WorkspaceMembershipService {
  /**
   * Call only once the user has proved the address is theirs. Until then an
   * account typed with someone else's address must not join their team.
   */
  async joinInvited(userId: UUID, manager: EntityManager): Promise<void> {
    await manager.query(
      `INSERT INTO "workspace_members" ("workspace_id", "user_id", "role", "invited_by_id", "created_by_id")
       SELECT i."workspace_id", u."id", i."role"::text::"workspace_members_role_enum", i."invited_by_id", i."invited_by_id"
       FROM "workspace_invitations" i JOIN "user" u ON lower(u."email") = i."email"
       WHERE u."id" = $1
       ON CONFLICT ("workspace_id", "user_id") DO NOTHING`,
      [userId],
    );
    await manager.query(
      `DELETE FROM "workspace_invitations" i USING "user" u WHERE u."id" = $1 AND lower(u."email") = i."email"`,
      [userId],
    );
  }
}
