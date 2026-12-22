import { Column, Entity, Index } from "typeorm";
import { AbstractEntity } from "./abstract.entity";
import { UUID } from "../types/common.types";

/**
 * A UPC that Lens owns and may hand to a release (ID-1). Codes are imported by
 * an admin from the GS1 allocation; one is taken when a release is submitted.
 */
@Entity("upc_pool")
export class UpcPoolEntry extends AbstractEntity {
  // UPC (12 or 13 digits with a valid check digit)
  @Index({ unique: true })
  @Column({ name: "upc", type: "varchar", length: 14, nullable: false })
  upc!: string;

  // ASSIGNED RELEASE ID (null while the code is free)
  @Index()
  @Column({ name: "assigned_release_id", type: "uuid", nullable: true })
  assignedReleaseId?: UUID | null;

  // ASSIGNED AT
  @Column({ name: "assigned_at", type: "timestamptz", nullable: true })
  assignedAt?: Date | null;
}
