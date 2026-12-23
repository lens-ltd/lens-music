import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ReleaseStatus } from '../../constants/release.constants';
import { Contributor } from '../../entities/contributor.entity';
import { Label } from '../../entities/label.entity';
import { UUID } from '../../types/common.types';

/** The releases that name a contributor ($1), through a credit or a track's rights. */
const RELEASES_OF_CONTRIBUTOR = `
  SELECT rc."release_id" FROM "release_contributors" rc WHERE rc."contributor_id" = $1
  UNION
  SELECT t."release_id" FROM "track_contributors" tc JOIN "tracks" t ON t."id" = tc."track_id"
  WHERE tc."contributor_id" = $1 AND t."deleted_at" IS NULL
  UNION
  SELECT t."release_id" FROM "track_rights_controllers" trc JOIN "tracks" t ON t."id" = trc."track_id"
  WHERE trc."contributor_id" = $1 AND t."deleted_at" IS NULL`;

/** The releases that name a label ($1). */
const RELEASES_OF_LABEL = `
  SELECT rl."release_id" FROM "release_labels" rl WHERE rl."label_id" = $1
  UNION
  SELECT t."release_id" FROM "track_rights_controllers" trc JOIN "tracks" t ON t."id" = trc."track_id"
  WHERE trc."label_id" = $1 AND t."deleted_at" IS NULL`;

/**
 * Deletes a contributor or a label without touching a release that is out of
 * its workspace's hands (SEC-16). The record is only marked as deleted. It is
 * taken off the workspace's own drafts, so none of them names someone who can
 * no longer be found.
 */
@Injectable()
export class CatalogUsageService {
  constructor(private readonly dataSource: DataSource) {}

  async deleteContributor(id: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const releases = await this.draftsNaming(manager, 'contributor', RELEASES_OF_CONTRIBUTOR, id);
      await manager.query(
        `DELETE FROM "release_contributors" WHERE "contributor_id" = $1 AND "release_id" = ANY($2::uuid[])`,
        [id, releases],
      );
      await manager.query(
        `DELETE FROM "track_contributors" tc USING "tracks" t
         WHERE t."id" = tc."track_id" AND tc."contributor_id" = $1 AND t."release_id" = ANY($2::uuid[])`,
        [id, releases],
      );
      await this.clearRights(manager, 'contributor_id', id, releases);
      await manager.query(
        `DELETE FROM "contributor_memberships" WHERE "parent_contributor_id" = $1 OR "member_contributor_id" = $1`,
        [id],
      );
      await this.reopen(manager, releases);
      await manager.getRepository(Contributor).softDelete(id);
    });
  }

  async deleteLabel(id: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const releases = await this.draftsNaming(manager, 'label', RELEASES_OF_LABEL, id);
      await manager.query(
        `DELETE FROM "release_labels" WHERE "label_id" = $1 AND "release_id" = ANY($2::uuid[])`,
        [id, releases],
      );
      await this.clearRights(manager, 'label_id', id, releases);
      await manager.query(`UPDATE "workspaces" SET "default_label_id" = NULL WHERE "default_label_id" = $1`, [id]);
      await this.reopen(manager, releases);
      await manager.getRepository(Label).softDelete(id);
    });
  }

  /**
   * The drafts that name the record. Refuses when anything else does, with a
   * count only: a title could belong to another workspace.
   */
  private async draftsNaming(
    manager: EntityManager,
    kind: 'contributor' | 'label',
    releasesNaming: string,
    id: UUID,
  ): Promise<UUID[]> {
    // The lock conflicts with the one a new credit takes on this row, so none
    // can be added between the check and the delete.
    const [record]: Array<{ workspaceId: UUID }> = await manager.query(
      `SELECT "workspace_id" AS "workspaceId" FROM "${kind}s" WHERE "id" = $1 AND "deleted_at" IS NULL FOR UPDATE`,
      [id],
    );
    if (!record) throw new NotFoundException(`${kind === 'label' ? 'Label' : 'Contributor'} not found`);

    const releases: Array<{ id: UUID; editable: boolean }> = await manager.query(
      `SELECT r."id", (r."workspace_id" = $2 AND r."status"::text = ANY($3::text[])) AS "editable"
       FROM "releases" r WHERE r."id" IN (${releasesNaming}) AND r."deleted_at" IS NULL`,
      [id, record.workspaceId, [ReleaseStatus.DRAFT, ReleaseStatus.VALIDATED]],
    );
    const held = releases.filter((release) => !release.editable).length;
    if (held > 0) {
      throw new ConflictException(
        `This ${kind} is named on ${held} ${held === 1 ? 'release' : 'releases'} already submitted or in another workspace, so it cannot be deleted`,
      );
    }
    return releases.map((release) => release.id);
  }

  /** The rights stay, under the name written on them. */
  private async clearRights(
    manager: EntityManager,
    column: 'contributor_id' | 'label_id',
    id: UUID,
    releases: UUID[],
  ): Promise<void> {
    await manager.query(
      `UPDATE "track_rights_controllers" trc SET "${column}" = NULL FROM "tracks" t
       WHERE t."id" = trc."track_id" AND trc."${column}" = $1 AND t."release_id" = ANY($2::uuid[])`,
      [id, releases],
    );
  }

  /** A validated release that lost a credit has to be checked again. */
  private async reopen(manager: EntityManager, releases: UUID[]): Promise<void> {
    await manager.query(
      `UPDATE "releases" SET "status" = 'DRAFT' WHERE "id" = ANY($1::uuid[]) AND "status" = 'VALIDATED'`,
      [releases],
    );
  }
}
