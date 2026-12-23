import { MigrationInterface, QueryRunner } from 'typeorm';

/** ID-3. How a label numbers its releases, and the number that comes next. */
export class LabelCatalogueNumbers1798043000000 implements MigrationInterface {
  name = 'LabelCatalogueNumbers1798043000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "labels" ADD "catalog_pattern" character varying(30)`);
    await queryRunner.query(`ALTER TABLE "labels" ADD "catalog_next_number" integer NOT NULL DEFAULT 1`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "labels" DROP COLUMN "catalog_next_number"`);
    await queryRunner.query(`ALTER TABLE "labels" DROP COLUMN "catalog_pattern"`);
  }
}
