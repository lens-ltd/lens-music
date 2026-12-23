import { UUID } from "../types/common.types";
import { Workspace } from "./workspace.entity";
import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { countriesList } from '../constants/location.constant';
import { AbstractEntity } from './abstract.entity';

@Entity('labels')
export class Label extends AbstractEntity {
  // WORKSPACE: who owns this record (RBAC-9). `createdById` only says who typed it in.
  @Index()
  @Column({ name: "workspace_id", type: "uuid", nullable: false })
  workspaceId!: UUID;

  @ManyToOne(() => Workspace, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "workspace_id" })
  workspace?: Workspace;

  // NAME
  @Column({ name: 'name', length: 255, type: 'varchar', nullable: false })
  name: string;

  // EMAIL
  @Column({ length: 255, type: 'varchar', nullable: true })
  email: string;

  // DESCRIPTION
  @Column({ name: 'description', length: 255, type: 'varchar', nullable: true })
  description: string;

  // COUNTRY
  @Column({
    name: 'country',
    type: 'enum',
    enum: countriesList.map((country) => country.code),
    nullable: false,
    default: 'RW',
  })
  country?: string;

  // DDEX PARTY ID
  @Column({ name: 'ddex_party_id', type: 'varchar', length: 50, nullable: true })
  ddexPartyId?: string;

  // CATALOGUE NUMBERS: how the label numbers its releases, e.g. KGL-YYYY-###, and the next number (ID-3)
  @Column({ name: 'catalog_pattern', type: 'varchar', length: 30, nullable: true })
  catalogPattern?: string | null;

  @Column({ name: 'catalog_next_number', type: 'integer', nullable: false, default: 1 })
  catalogNextNumber!: number;

  // DELETED AT: a deleted record is kept, because old releases still name it
  @DeleteDateColumn({ name: "deleted_at", type: "timestamp", nullable: true })
  deletedAt?: Date;
}
