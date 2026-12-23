import { MigrationInterface, QueryRunner } from 'typeorm';

/** ACCT-6. When an account goes, and that it has gone. */
export class AccountDeletion1798040000000 implements MigrationInterface {
  name = 'AccountDeletion1798040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "deletion_due_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "user" ADD "erased_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(
      `CREATE INDEX "IDX_user_deletion_due" ON "user" ("deletion_due_at") WHERE "deletion_due_at" IS NOT NULL`,
    );
    // The API cannot change the audit log. This is the one exception, run with
    // the rights of the owner of the tables: it takes the address of a deleted
    // account out of its entries, and nothing else.
    await queryRunner.query(`
      CREATE FUNCTION "forget_in_audit_log"("person" uuid) RETURNS void
      LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
        UPDATE public."audit_logs" SET "actor_email" = NULL, "ip" = NULL
         WHERE "actor_id" = person
           AND EXISTS (SELECT 1 FROM public."user" WHERE "id" = person AND "erased_at" IS NOT NULL)
      $$`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP FUNCTION "forget_in_audit_log"(uuid)`);
    await queryRunner.query(`DROP INDEX "IDX_user_deletion_due"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "erased_at"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "deletion_due_at"`);
  }
}
