import { MigrationInterface, QueryRunner } from 'typeorm';

/** ACCT-2. The emails each person turned off. */
export class EmailPreferences1798032000000 implements MigrationInterface {
  name = 'EmailPreferences1798032000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "emails_off" character varying array NOT NULL DEFAULT '{}'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "emails_off"`);
  }
}
