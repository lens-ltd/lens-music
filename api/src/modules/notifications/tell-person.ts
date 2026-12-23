import { EntityManager } from 'typeorm';
import { NotificationKind } from '../../entities/notification.entity';
import { UUID } from '../../types/common.types';

/**
 * Puts a line under someone's bell (UI-6). In a transaction it stands or falls
 * with what it tells of. Someone without an account, by id or by email, is
 * passed over.
 */
export const tellPerson = async (
  manager: EntityManager,
  to: { userId: UUID } | { email: string },
  { kind, subject, path }: { kind: NotificationKind; subject?: string | null; path: string },
): Promise<void> => {
  const [column, value] = 'userId' in to ? ['"id"', to.userId] : ['lower("email")', to.email.toLowerCase()];
  await manager.query(
    `INSERT INTO "notifications" ("user_id", "kind", "subject", "path")
     SELECT "id", $2, $3, $4 FROM "user" WHERE ${column} = $1`,
    [value, kind, (subject ?? '').slice(0, 255), path],
  );
};
