import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SEC-14. Marks the confirmation links of a sign-up, which are followed by the
 * welcome email. Links already sent stay false: their welcome email went out
 * at sign-up.
 */
export class SignUpConfirmation1798021000000 implements MigrationInterface {
  name = 'SignUpConfirmation1798021000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "email_verification_tokens" ADD "is_sign_up" boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "email_verification_tokens" DROP COLUMN "is_sign_up"`);
  }
}
