import { Workspace } from "./workspace.entity";
import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from "typeorm";
import { Person } from "./person.entity";
import { ContributorVerificationRequest } from "./contributor-verification-request.entity";
import {
  ContributorProfileLinkType,
  ContributorType,
  ContributorVerificationStatus,
} from "../constants/contributor.constants";
import { UUID } from "../types/common.types";
import { UserStatus } from "../constants/user.constants";
import { ContributorMembership } from "./contributor-membership.entity";
import { ContributorManager } from "./contributor-manager.entity";

@Entity("contributors")
export class Contributor extends Person {
  // WORKSPACE: who owns this record (RBAC-9). `createdById` only says who typed it in.
  @Index()
  @Column({ name: "workspace_id", type: "uuid", nullable: false })
  workspaceId!: UUID;

  @ManyToOne(() => Workspace, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "workspace_id" })
  workspace?: Workspace;

  // DISPLAY NAME
  @Column({
    name: "display_name",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  displayName?: string;

  // VERIFICATION STATUS
  @Column({
    name: "verification_status",
    type: "enum",
    enum: ContributorVerificationStatus,
    nullable: false,
    default: ContributorVerificationStatus.NOT_VERIFIED,
  })
  verificationStatus!: ContributorVerificationStatus;

  // TYPE
  @Column({
    name: "type",
    type: "enum",
    enum: ContributorType,
    nullable: false,
    default: ContributorType.INDIVIDUAL,
  })
  type?: ContributorType;

  // PROFILE LINKS
  @Column({ name: "profile_links", type: "jsonb", nullable: true })
  profileLinks?: {
    type: ContributorProfileLinkType;
    url?: string;
  }[];

  // IPN (International Performer Number)
  @Column({ name: "ipn", type: "varchar", length: 50, nullable: true })
  ipn?: string;

  // IPI (Interested Parties Information)
  @Column({ name: "ipi", type: "varchar", length: 50, nullable: true })
  ipi?: string;

  // ISNI (International Standard Name Identifier)
  @Column({ name: "isni", type: "varchar", length: 16, nullable: true })
  isni?: string;

  // STATUS
  @Column({
    name: "status",
    type: "enum",
    enum: UserStatus,
    nullable: false,
    default: UserStatus.ACTIVE,
  })
  status!: UserStatus;

  // DELETED AT: a deleted record is kept, because old releases still name it
  @DeleteDateColumn({ name: "deleted_at", type: "timestamp", nullable: true })
  deletedAt?: Date;

  /**
   * RELATIONS
   */

  // VERIFICATION REQUESTS: who asked, with what evidence, and who decided
  @OneToMany(
    () => ContributorVerificationRequest,
    (request: ContributorVerificationRequest) => request.contributor
  )
  verificationRequests: ContributorVerificationRequest[];

  // PARENT MEMBERSHIPS (THIS CONTRIBUTOR IS THE PARENT/GROUP)
  @OneToMany(
    () => ContributorMembership,
    (membership: ContributorMembership) => membership.parentContributor
  )
  parentMemberships: ContributorMembership[];

  // CHILD MEMBERSHIPS (THIS CONTRIBUTOR BELONGS TO ANOTHER PARENT)
  @OneToMany(
    () => ContributorMembership,
    (membership: ContributorMembership) => membership.memberContributor
  )
  childMemberships: ContributorMembership[];

  // USERS ASSIGNED TO MANAGE THIS CONTRIBUTOR
  @OneToMany(
    () => ContributorManager,
    (manager: ContributorManager) => manager.contributor,
  )
  managers: ContributorManager[];
}
