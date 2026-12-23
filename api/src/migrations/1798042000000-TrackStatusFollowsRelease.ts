import { MigrationInterface, QueryRunner } from 'typeorm';

/** LIFE-8. Songs of releases that have moved on still said DRAFT or VALIDATED. */
export class TrackStatusFollowsRelease1798042000000 implements MigrationInterface {
  name = 'TrackStatusFollowsRelease1798042000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "tracks" t SET "status" = (CASE r."status"::text
          WHEN 'REVIEW' THEN 'VALIDATED'
          WHEN 'APPROVED' THEN 'READY'
          WHEN 'DELIVERING' THEN 'READY'
          WHEN 'DELIVERED' THEN 'DELIVERED'
          WHEN 'LIVE' THEN 'LIVE'
          WHEN 'TAKEDOWN_REQUESTED' THEN 'LIVE'
          WHEN 'TAKENDOWN' THEN 'TAKENDOWN'
        END)::"tracks_status_enum"
        FROM "releases" r
       WHERE r."id" = t."release_id" AND r."status"::text NOT IN ('DRAFT', 'VALIDATED')`);
  }

  /** The statuses it replaced meant nothing, so there is nothing to put back. */
  public async down(): Promise<void> {}
}
