import { MigrationInterface, QueryRunner } from 'typeorm';

const TYPE = '"public"."contributor_verification_requests_status_enum"';

/** SEC-17. A verification request can be closed after it was approved. */
export class ClosedVerificationRequests1798023000000 implements MigrationInterface {
  name = 'ClosedVerificationRequests1798023000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.replace(queryRunner, ['PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'CLOSED'], `"status"::text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The contributor stays unverified; its request reads as rejected.
    await this.replace(
      queryRunner,
      ['PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED'],
      `(CASE WHEN "status" = 'CLOSED' THEN 'REJECTED' ELSE "status"::text END)`,
    );
  }

  private async replace(queryRunner: QueryRunner, values: string[], using: string): Promise<void> {
    const table = '"contributor_verification_requests"';
    await queryRunner.query(`ALTER TYPE ${TYPE} RENAME TO "contributor_verification_requests_status_enum_old"`);
    await queryRunner.query(`CREATE TYPE ${TYPE} AS ENUM(${values.map((value) => `'${value}'`).join(', ')})`);
    await queryRunner.query(`ALTER TABLE ${table} ALTER COLUMN "status" DROP DEFAULT`);
    await queryRunner.query(`ALTER TABLE ${table} ALTER COLUMN "status" TYPE ${TYPE} USING ${using}::${TYPE}`);
    await queryRunner.query(`ALTER TABLE ${table} ALTER COLUMN "status" SET DEFAULT 'PENDING'`);
    await queryRunner.query(`DROP TYPE "public"."contributor_verification_requests_status_enum_old"`);
  }
}
