import { MigrationInterface, QueryRunner } from 'typeorm';

/** SEC-18. Tries to sign in, by a hash of the address. */
export class AuthAttempts1798025000000 implements MigrationInterface {
  name = 'AuthAttempts1798025000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "auth_attempts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email_hash" character(64) NOT NULL,
         "ip" character varying(64), "outcome" character varying(10) NOT NULL,
         "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
         CONSTRAINT "PK_auth_attempts" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_auth_attempts_email" ON "auth_attempts" ("email_hash", "created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_auth_attempts_created_at" ON "auth_attempts" ("created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "auth_attempts"`);
  }
}
