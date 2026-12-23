import { MigrationInterface, QueryRunner } from 'typeorm';

/** VER-1. Documents given with a verification request. */
export class VerificationFiles1798030000000 implements MigrationInterface {
  name = 'VerificationFiles1798030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "verification_files" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(),
         "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         "request_id" uuid NOT NULL, "workspace_id" uuid, "name" character varying(150) NOT NULL,
         "type" character varying(40) NOT NULL, "size_bytes" integer NOT NULL, "storage_key" character varying(200) NOT NULL,
         CONSTRAINT "PK_verification_files" PRIMARY KEY ("id"),
         CONSTRAINT "FK_verification_files_request" FOREIGN KEY ("request_id") REFERENCES "contributor_verification_requests"("id") ON DELETE CASCADE,
         CONSTRAINT "FK_verification_files_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL)`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_verification_files_request_id" ON "verification_files" ("request_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "verification_files"`);
  }
}
