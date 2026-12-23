import { MigrationInterface, QueryRunner } from 'typeorm';

/** LIFE-5. A draft of changes to a release that stores already have. */
export class ReleaseRevisions1798041000000 implements MigrationInterface {
  name = 'ReleaseRevisions1798041000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['releases', 'tracks']) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD "revision_of_id" uuid`);
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_revision_of" FOREIGN KEY ("revision_of_id") REFERENCES "${table}"("id") ON DELETE CASCADE`,
      );
    }
    await queryRunner.query(`CREATE INDEX "IDX_tracks_revision_of" ON "tracks" ("revision_of_id")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_releases_open_revision" ON "releases" ("revision_of_id") WHERE "deleted_at" IS NULL`,
    );
    // A revision carries the codes of its release, so they are unique among releases only.
    await queryRunner.query(`ALTER TABLE "releases" DROP CONSTRAINT "UQ_ec244b7d153406978faf7e3996a"`);
    await queryRunner.query(`ALTER TABLE "releases" DROP CONSTRAINT "UQ_aee5e22bee95d1df934ec66915b"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_releases_upc" ON "releases" ("upc") WHERE "revision_of_id" IS NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_releases_grid" ON "releases" ("grid") WHERE "revision_of_id" IS NULL`);
    await queryRunner.query(`DROP INDEX "UQ_tracks_isrc"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_tracks_isrc" ON "tracks" ("isrc") WHERE "deleted_at" IS NULL AND "revision_of_id" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "releases" WHERE "revision_of_id" IS NOT NULL`);
    await queryRunner.query(`DROP INDEX "UQ_tracks_isrc"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_tracks_isrc" ON "tracks" ("isrc") WHERE "deleted_at" IS NULL`);
    await queryRunner.query(`DROP INDEX "UQ_releases_grid"`);
    await queryRunner.query(`DROP INDEX "UQ_releases_upc"`);
    await queryRunner.query(`ALTER TABLE "releases" ADD CONSTRAINT "UQ_aee5e22bee95d1df934ec66915b" UNIQUE ("grid")`);
    await queryRunner.query(`ALTER TABLE "releases" ADD CONSTRAINT "UQ_ec244b7d153406978faf7e3996a" UNIQUE ("upc")`);
    await queryRunner.query(`DROP INDEX "UQ_releases_open_revision"`);
    await queryRunner.query(`DROP INDEX "IDX_tracks_revision_of"`);
    for (const table of ['tracks', 'releases']) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP CONSTRAINT "FK_${table}_revision_of"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "revision_of_id"`);
    }
  }
}
