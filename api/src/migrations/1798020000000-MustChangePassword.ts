import { MigrationInterface, QueryRunner } from 'typeorm';

/** SEC-2. Existing users keep their password: the column starts false for everyone. */
export class MustChangePassword1798020000000 implements MigrationInterface {
  name = 'MustChangePassword1798020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "must_change_password" boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "must_change_password"`);
  }
}
