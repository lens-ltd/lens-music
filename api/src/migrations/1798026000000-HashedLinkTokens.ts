import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SEC-10. Invitation and reset links are kept as a hash. Invitations already
 * sent keep working; reset links already sent stop, and can be asked for again.
 */
export class HashedLinkTokens1798026000000 implements MigrationInterface {
  name = 'HashedLinkTokens1798026000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_1c885f83eb2a34fedd887e43e8"`);
    await queryRunner.query(`ALTER TABLE "user_invitations" ADD "token_hash" character varying(64)`);
    await queryRunner.query(
      `UPDATE "user_invitations" SET "token_hash" = encode(sha256(convert_to("token", 'UTF8')), 'hex')
       WHERE "token" IS NOT NULL AND "status" = 'PENDING'`,
    );
    await queryRunner.query(`ALTER TABLE "user_invitations" DROP COLUMN "token"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_user_invitations_token_hash" ON "user_invitations" ("token_hash")`);

    await queryRunner.query(`DELETE FROM "password_reset_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ab673f0e63eac966762155508e"`);
    await queryRunner.query(`ALTER TABLE "password_reset_tokens" DROP COLUMN "token"`);
    await queryRunner.query(`ALTER TABLE "password_reset_tokens" ADD "token_hash" character varying(64) NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_password_reset_tokens_token_hash" ON "password_reset_tokens" ("token_hash")`);

    // Links used to be part of the address of a request, which the audit log kept.
    await queryRunner.query(`UPDATE "audit_logs" SET "params" = nullif("params" - 'token', '{}'::jsonb) WHERE "params" ? 'token'`);
  }

  /** A hash cannot be turned back into a link: invitations have to be sent again. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "password_reset_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_password_reset_tokens_token_hash"`);
    await queryRunner.query(`ALTER TABLE "password_reset_tokens" DROP COLUMN "token_hash"`);
    await queryRunner.query(`ALTER TABLE "password_reset_tokens" ADD "token" character varying(255) NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ab673f0e63eac966762155508e" ON "password_reset_tokens" ("token")`);

    await queryRunner.query(`DROP INDEX "public"."UQ_user_invitations_token_hash"`);
    await queryRunner.query(`ALTER TABLE "user_invitations" DROP COLUMN "token_hash"`);
    await queryRunner.query(`ALTER TABLE "user_invitations" ADD "token" character varying(255)`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_1c885f83eb2a34fedd887e43e8" ON "user_invitations" ("token")`);
  }
}
