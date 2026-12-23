import { MigrationInterface, QueryRunner } from 'typeorm';

/** Credits, labels and rights holders: the row that names them, and what a hard delete used to do. */
const REFERENCES = [
  ['release_contributors', 'FK_28be0f7370817219be4b3ed634a', 'contributor_id', 'contributors', 'CASCADE'],
  ['track_contributors', 'FK_1ed95138f02366158b70e9c85bd', 'contributor_id', 'contributors', 'CASCADE'],
  ['release_labels', 'FK_4786135b76283d3eafe317451cb', 'label_id', 'labels', 'CASCADE'],
  ['track_rights_controllers', 'FK_1872c188b4a8bca0021b04df5e4', 'contributor_id', 'contributors', 'SET NULL'],
  ['track_rights_controllers', 'FK_e4bebf7c71c5d3bdb172d56fda5', 'label_id', 'labels', 'SET NULL'],
] as const;

/**
 * SEC-16. Contributors, labels and tracks are marked as deleted instead of
 * removed, and the database refuses to drop one that a credit still names. A
 * deleted track gives up its place on the release and its ISRC, so both unique
 * rules only count tracks that are not deleted.
 */
export class SoftDeletedCatalogue1798022000000 implements MigrationInterface {
  name = 'SoftDeletedCatalogue1798022000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['contributors', 'labels', 'tracks']) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD "deleted_at" TIMESTAMP`);
    }
    await this.pointAt(queryRunner, () => 'RESTRICT');
    await queryRunner.query(`ALTER TABLE "tracks" DROP CONSTRAINT "UQ_4f01c0511dd60d0c86004f6494e"`);
    await queryRunner.query(`ALTER TABLE "tracks" DROP CONSTRAINT "UQ_6ae2eaef073a714ca126645be20"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_tracks_position" ON "tracks" ("release_id", "disc_number", "track_number") WHERE "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_tracks_isrc" ON "tracks" ("isrc") WHERE "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // What was marked as deleted goes for good, as it did before.
    await queryRunner.query(`DELETE FROM "tracks" WHERE "deleted_at" IS NOT NULL`);
    await this.pointAt(queryRunner, (before) => before);
    await queryRunner.query(`DELETE FROM "contributors" WHERE "deleted_at" IS NOT NULL`);
    await queryRunner.query(`DELETE FROM "labels" WHERE "deleted_at" IS NOT NULL`);
    await queryRunner.query(`DROP INDEX "UQ_tracks_isrc"`);
    await queryRunner.query(`DROP INDEX "UQ_tracks_position"`);
    await queryRunner.query(`ALTER TABLE "tracks" ADD CONSTRAINT "UQ_6ae2eaef073a714ca126645be20" UNIQUE ("isrc")`);
    await queryRunner.query(
      `ALTER TABLE "tracks" ADD CONSTRAINT "UQ_4f01c0511dd60d0c86004f6494e" UNIQUE ("release_id", "disc_number", "track_number")`,
    );
    for (const table of ['tracks', 'labels', 'contributors']) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "deleted_at"`);
    }
  }

  private async pointAt(queryRunner: QueryRunner, rule: (before: string) => string): Promise<void> {
    for (const [table, constraint, column, target, before] of REFERENCES) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP CONSTRAINT "${constraint}"`);
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${constraint}" FOREIGN KEY ("${column}")
         REFERENCES "${target}"("id") ON DELETE ${rule(before)} ON UPDATE CASCADE`,
      );
    }
  }
}
