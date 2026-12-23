import { MigrationInterface, QueryRunner } from 'typeorm';

/** SEC-5. Uploads signed but not registered yet. */
export class PendingUploads1798024000000 implements MigrationInterface {
  name = 'PendingUploads1798024000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "pending_uploads" ("public_id" character varying(512) NOT NULL,
         "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "PK_pending_uploads" PRIMARY KEY ("public_id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_pending_uploads_created_at" ON "pending_uploads" ("created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "pending_uploads"`);
  }
}
