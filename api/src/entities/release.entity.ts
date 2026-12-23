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
import { AbstractEntity } from "./abstract.entity";
import type { User } from "./user.entity";
import { UUID } from "../types/common.types";
import { Track } from "./track.entity";
import { ReleaseNavigationFlow } from "./release-navigation-flow.entity";
import { ReleaseGenre } from "./release-genre.entity";
import { ReleaseStore } from "./release-store.entity";
import { ReleaseLabel } from "./release-label.entity";
import { Deal } from "./deal.entity";
import { ReleaseTerritoryDetail } from "./release-territory-detail.entity";
import { RelatedRelease } from "./related-release.entity";
import {
  ReleaseParentalAdvisory,
  ReleaseRightsLine,
  ReleaseStatus,
  ReleaseType,
  ReleaseTerritoryMode,
} from "../constants/release.constants";

@Entity("releases")
@Index("UQ_releases_open_revision", ["revisionOfId"], { unique: true, where: '"deleted_at" IS NULL' })
// A revision carries the codes of its release.
@Index("UQ_releases_upc", ["upc"], { unique: true, where: '"revision_of_id" IS NULL' })
@Index("UQ_releases_grid", ["grid"], { unique: true, where: '"revision_of_id" IS NULL' })
export class Release extends AbstractEntity {
  // WORKSPACE: who owns this record (RBAC-9). `createdById` only says who typed it in.
  @Index()
  @Column({ name: "workspace_id", type: "uuid", nullable: false })
  workspaceId!: UUID;

  @ManyToOne(() => Workspace, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "workspace_id" })
  workspace?: Workspace;

  // REVISION OF: set on a draft of changes to a release that stores have (LIFE-5)
  @Column({ name: "revision_of_id", type: "uuid", nullable: true })
  revisionOfId?: UUID | null;

  @ManyToOne(() => Release, { onDelete: "CASCADE" })
  @JoinColumn({ name: "revision_of_id", foreignKeyConstraintName: "FK_releases_revision_of" })
  revisionOf?: Release | null;

  // TITLE (empty until the artist names a new draft)
  @Column({ name: "title", type: "varchar", length: 500, nullable: false, default: "" })
  title!: string;

  // UPC
  @Column({
    name: "upc",
    type: "varchar",
    length: 14,
    nullable: true,
  })
  upc?: string;

  // VERSION
  @Column({ name: "version", type: "varchar", length: 255, nullable: true })
  version?: string;

  // COVER ART
  @Column({
    name: "cover_art_url",
    type: "varchar",
    length: 1024,
    nullable: true,
  })
  coverArtUrl?: string;

  @Column({ name: "cover_art_width", type: "integer", nullable: true })
  coverArtWidth?: number;

  @Column({ name: "cover_art_height", type: "integer", nullable: true })
  coverArtHeight?: number;

  // PRODUCTION YEAR
  @Column({ name: "production_year", type: "integer", nullable: true })
  productionYear: number;

  // CATALOG NUMBER
  @Column({
    name: "catalog_number",
    type: "varchar",
    length: 50,
    nullable: true,
  })
  catalogNumber?: string;

  // TITLE VERSION
  @Column({
    name: "title_version",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  titleVersion?: string;

  // RELEASE TYPE
  @Column({
    name: "type",
    type: "enum",
    enum: ReleaseType,
    nullable: true,
    default: ReleaseType.ALBUM,
  })
  type?: ReleaseType;

  // PRIMARY LANGUAGE
  @Column({
    name: "primary_language",
    type: "varchar",
    length: 5,
    nullable: true,
  })
  primaryLanguage?: string;

  // C LINE
  @Column({ name: "c_line", type: "jsonb", nullable: true })
  cLine?: ReleaseRightsLine | null;

  // P LINE
  @Column({ name: "p_line", type: "jsonb", nullable: true })
  pLine?: ReleaseRightsLine | null;

  // ORIGINAL RELEASE DATE
  @Column({ name: "original_release_date", type: "date", nullable: true })
  originalReleaseDate?: string;

  // DIGITAL RELEASE DATE
  @Column({ name: "digital_release_date", type: "date", nullable: true })
  digitalReleaseDate?: string;

  // DELIVERED DATE
  @Column({ name: "delivered_date", type: "date", nullable: true })
  deliveredDate?: string;

  // PREORDER DATE
  @Column({ name: "preorder_date", type: "date", nullable: true })
  preorderDate?: string;

  // PARENTAL ADVISORY
  @Column({
    name: "parental_advisory",
    type: "enum",
    enum: ReleaseParentalAdvisory,
    nullable: false,
    default: ReleaseParentalAdvisory.NOT_EXPLICIT,
  })
  parentalAdvisory!: ReleaseParentalAdvisory;

  // STATUS
  @Column({
    name: "status",
    type: "enum",
    enum: ReleaseStatus,
    nullable: false,
    default: ReleaseStatus.DRAFT,
  })
  status!: ReleaseStatus;

  // METADATA LANGUAGE
  @Column({
    name: "metadata_language",
    type: "varchar",
    length: 5,
    nullable: true,
  })
  metadataLanguage?: string;

  // TERRITORIES
  @Column({
    name: "territories",
    type: "jsonb",
    nullable: true,
    default: () => "'[]'",
  })
  territories?: string[];

  // TERRITORY MODE (how `territories` is read; worldwide stores no list)
  @Column({
    name: "territory_mode",
    type: "enum",
    enum: ReleaseTerritoryMode,
    nullable: false,
    default: ReleaseTerritoryMode.WORLDWIDE,
  })
  territoryMode!: ReleaseTerritoryMode;

  // AUTO ADD NEW STORES (send to every store, and to stores added later)
  @Column({ name: "auto_add_new_stores", type: "boolean", nullable: false, default: true })
  autoAddNewStores!: boolean;

  // RELEASE ASAP (the date is set from the lead time when the release is submitted)
  @Column({ name: "release_asap", type: "boolean", nullable: false, default: true })
  releaseAsap!: boolean;

  // RIGHTS CONFIRMED AT (the submitter's tick on the review step)
  @Column({ name: "rights_confirmed_at", type: "timestamp", nullable: true })
  rightsConfirmedAt?: Date;

  // RIGHTS CONFIRMED BY ID
  @Column({ name: "rights_confirmed_by_id", type: "uuid", nullable: true })
  rightsConfirmedById?: UUID;

  // AGREEMENT VERSION (the artist agreement the rights were confirmed under)
  @Column({ name: "agreement_version", type: "varchar", length: 32, nullable: true })
  agreementVersion?: string;

  // TRACKS
  @OneToMany(() => Track, (track) => track.release)
  tracks!: Track[];

  // RELEASE NAVIGATION FLOWS
  @OneToMany(
    () => ReleaseNavigationFlow,
    (releaseNavigationFlow) => releaseNavigationFlow.release,
  )
  releaseNavigationFlows!: ReleaseNavigationFlow[];

  // RELEASE GENRES
  @OneToMany(() => ReleaseGenre, (releaseGenre) => releaseGenre.release)
  genres!: ReleaseGenre[];
  // RELEASE STORES
  @OneToMany(() => ReleaseStore, (releaseStore) => releaseStore.release)
  releaseStores!: ReleaseStore[];

  // RELEASE LABELS
  @OneToMany(() => ReleaseLabel, (releaseLabel) => releaseLabel.release)
  releaseLabels!: ReleaseLabel[];

  // DEALS
  @OneToMany(() => Deal, (deal) => deal.release)
  deals!: Deal[];

  @OneToMany(() => ReleaseTerritoryDetail, (d) => d.release)
  territoryDetails!: ReleaseTerritoryDetail[];

  @OneToMany(() => RelatedRelease, (r) => r.release)
  outgoingRelatedReleases!: RelatedRelease[];

  // GRid (Global Release Identifier)
  @Column({ name: "grid", type: "varchar", length: 18, nullable: true })
  grid?: string;

  // COVER ART CHECKSUM (SHA-256)
  @Column({ name: "cover_art_checksum_sha256", type: "char", length: 64, nullable: true })
  coverArtChecksumSha256?: string;

  // COVER ART CHECKSUM MD5 (several stores ask for it in the delivery manifest)
  @Column({ name: 'cover_art_checksum_md5', type: 'char', length: 32, nullable: true })
  coverArtChecksumMd5?: string;

  // TAKEDOWN REQUEST (LIFE-6): the owner asks, operations approves or declines.
  @Column({ name: 'takedown_requested_at', type: 'timestamptz', nullable: true })
  takedownRequestedAt?: Date | null;

  @Column({ name: 'takedown_requested_by_id', type: 'uuid', nullable: true })
  takedownRequestedById?: UUID | null;

  @Column({ name: 'takedown_reason', type: 'text', nullable: true })
  takedownReason?: string | null;

  // COVER ART FILE SIZE (BYTES)
  @Column({ name: "cover_art_file_size_bytes", type: "bigint", nullable: true })
  coverArtFileSizeBytes?: number;

  // DESCRIPTION
  @Column({ name: "description", type: "text", nullable: true })
  description?: string;

  // KEYWORDS
  @Column({ name: "keywords", type: "jsonb", nullable: true, default: () => "'[]'" })
  keywords?: string[];

  // MARKETING COMMENT
  @Column({ name: "marketing_comment", type: "text", nullable: true })
  marketingComment?: string;

  // SUBMITTED BY ID (who sent the release to review; may not approve it)
  @Column({ name: "submitted_by_id", type: "uuid", nullable: true })
  submittedById?: UUID;

  // SUBMITTED AT
  @Column({ name: "submitted_at", type: "timestamp", nullable: true })
  submittedAt?: Date;

  // DELETED AT (soft delete; only drafts can be deleted)
  @DeleteDateColumn({ name: "deleted_at", type: "timestamp", nullable: true })
  deletedAt?: Date;

  // REVIEW NOTES (reviewer feedback, set on rejection)
  @Column({ name: "review_notes", type: "text", nullable: true })
  reviewNotes?: string;

  // REVIEW REASON (why it was sent back; one of REVIEW_REASONS)
  @Column({ name: "review_reason_code", type: "varchar", length: 60, nullable: true })
  reviewReasonCode?: string | null;

  // REVIEW CLAIM (the reviewer working on it; read through ReleaseReviewService)
  @Column({ name: "review_claimed_by_id", type: "uuid", nullable: true, select: false })
  reviewClaimedById?: UUID | null;

  @Column({ name: "review_claimed_at", type: "timestamptz", nullable: true, select: false })
  reviewClaimedAt?: Date | null;

  // REVIEWED BY ID
  @Column({ name: "reviewed_by_id", type: "uuid", nullable: true })
  reviewedById?: UUID;

  // REVIEWED AT
  @Column({ name: "reviewed_at", type: "timestamp", nullable: true })
  reviewedAt?: Date;

  // REVIEWED BY (lazy require avoids circular import)
  @ManyToOne(() => require("./user.entity").User, {
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
    nullable: true,
  })
  @JoinColumn({ name: "reviewed_by_id" })
  reviewedBy?: User;

  @ManyToOne(() => require("./user.entity").User, {
    onDelete: "SET NULL",
    nullable: true,
  })
  @JoinColumn({ name: "review_claimed_by_id" })
  reviewClaimedBy?: User;
}
