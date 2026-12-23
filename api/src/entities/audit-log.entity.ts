import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';

/**
 * One change someone made (RBAC-10). Written for every request that changes
 * something and succeeds. Rows are never edited or deleted by the application,
 * and they keep no relation to the rows they describe, so they outlive them.
 */
@Entity('audit_logs')
@Index(['entityType', 'entityId'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: UUID;

  @Index()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Who did it; null for something done without signing in. */
  @Index()
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: UUID | null;

  /** The actor's email at the time, kept in case the account changes later. */
  @Column({ name: 'actor_email', type: 'varchar', length: 320, nullable: true })
  actorEmail!: string | null;

  /** What was done, as `area.handler`: `roles.setRolePermissions`. */
  @Index()
  @Column({ name: 'action', type: 'varchar', length: 120 })
  action!: string;

  @Column({ name: 'method', type: 'varchar', length: 10 })
  method!: string;

  /** The route as registered, with parameter names and not their values. */
  @Column({ name: 'route', type: 'varchar', length: 300 })
  route!: string;

  /** What kind of thing was changed: `role`, `user`, `release`. */
  @Column({ name: 'entity_type', type: 'varchar', length: 60, nullable: true })
  entityType!: string | null;

  @Column({ name: 'entity_id', type: 'varchar', length: 64, nullable: true })
  entityId!: string | null;

  /** The fields that changed: `{ before, after }`. Only for the covered actions. */
  @Column({ name: 'changes', type: 'jsonb', nullable: true })
  changes!: { before: Record<string, unknown> | null; after: Record<string, unknown> | null } | null;

  /** The route parameters. Request bodies are never stored. */
  @Column({ name: 'params', type: 'jsonb', nullable: true })
  params!: Record<string, string> | null;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip!: string | null;
}
