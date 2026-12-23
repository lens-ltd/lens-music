import { MigrationInterface, QueryRunner } from 'typeorm';

/** MONEY-4. What a workspace is paid in, and the rate of each change of currency. */
export class PayoutCurrency1798037000000 implements MigrationInterface {
  name = 'PayoutCurrency1798037000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "workspaces" ADD "payout_currency" character(3)`);
    await queryRunner.query(`
      ALTER TABLE "ledger_transactions"
        ADD "from_currency" character(3),
        ADD "to_currency" character(3),
        ADD "rate" numeric(24,12)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ledger_transactions" DROP COLUMN "rate", DROP COLUMN "to_currency", DROP COLUMN "from_currency"`);
    await queryRunner.query(`ALTER TABLE "workspaces" DROP COLUMN "payout_currency"`);
  }
}
