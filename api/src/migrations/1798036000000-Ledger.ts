import { MigrationInterface, QueryRunner } from 'typeorm';

/** MONEY-1, MONEY-3. The ledger, which only grows, and Lens's share of sales. */
export class Ledger1798036000000 implements MigrationInterface {
  name = 'Ledger1798036000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ledger_accounts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "kind" character varying(20) NOT NULL,
        "workspace_id" uuid,
        "partner_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ledger_accounts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ledger_accounts_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ledger_accounts_partner" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ledger_accounts_workspace" ON "ledger_accounts" ("workspace_id") WHERE "workspace_id" IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ledger_accounts_partner" ON "ledger_accounts" ("partner_id") WHERE "partner_id" IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ledger_accounts_own" ON "ledger_accounts" ("kind") WHERE "workspace_id" IS NULL AND "partner_id" IS NULL`);

    await queryRunner.query(`
      CREATE TABLE "ledger_transactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "kind" character varying(20) NOT NULL,
        "report_file_id" uuid,
        "reverses_id" uuid,
        "created_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ledger_transactions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ledger_transactions_report" FOREIGN KEY ("report_file_id") REFERENCES "report_files"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ledger_transactions_reverses" FOREIGN KEY ("reverses_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_ledger_transactions_report" ON "ledger_transactions" ("report_file_id")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ledger_transactions_reverses" ON "ledger_transactions" ("reverses_id")`);

    await queryRunner.query(`
      CREATE TABLE "ledger_entries" (
        "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
        "transaction_id" uuid NOT NULL,
        "account_id" uuid NOT NULL,
        "currency" character(3) NOT NULL,
        "amount_minor" bigint NOT NULL,
        "release_id" uuid,
        "track_id" uuid,
        CONSTRAINT "PK_ledger_entries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ledger_entries_transaction" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ledger_entries_account" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ledger_entries_release" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_ledger_entries_track" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_ledger_entries_transaction" ON "ledger_entries" ("transaction_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_ledger_entries_account" ON "ledger_entries" ("account_id", "currency")`);

    // Whatever login the API uses, and whoever writes the SQL.
    await queryRunner.query(`
      CREATE FUNCTION "ledger_only_grows"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'The ledger cannot be changed. Add a transaction that puts it right.';
      END $$`);
    for (const table of ['ledger_accounts', 'ledger_transactions', 'ledger_entries']) {
      await queryRunner.query(`
        CREATE TRIGGER "TRG_${table}_only_grows" BEFORE UPDATE OR DELETE OR TRUNCATE ON "${table}"
        FOR EACH STATEMENT EXECUTE FUNCTION "ledger_only_grows"()`);
    }
    // The entries of a transaction are added in one statement, so they must agree when it ends.
    await queryRunner.query(`
      CREATE FUNCTION "ledger_entries_balance"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM ledger_entries
           WHERE transaction_id IN (SELECT transaction_id FROM added)
           GROUP BY transaction_id, currency HAVING sum(amount_minor) <> 0
        ) THEN
          RAISE EXCEPTION 'The entries of a transaction must add up to zero in each currency';
        END IF;
        RETURN NULL;
      END $$`);
    await queryRunner.query(`
      CREATE TRIGGER "TRG_ledger_entries_balance" AFTER INSERT ON "ledger_entries"
      REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION "ledger_entries_balance"()`);

    await queryRunner.query(`
      CREATE TABLE "commission_rates" (
        "effective_from" date NOT NULL,
        "basis_points" integer NOT NULL,
        CONSTRAINT "PK_commission_rates" PRIMARY KEY ("effective_from")
      )`);
    // The 15% the terms name, for every sale so far.
    await queryRunner.query(`INSERT INTO "commission_rates" ("effective_from", "basis_points") VALUES ('2000-01-01', 1500)`);

    await queryRunner.query(`ALTER TABLE "sales_lines" ADD "ledger_transaction_id" uuid`);
    await queryRunner.query(`
      ALTER TABLE "sales_lines" ADD CONSTRAINT "FK_sales_lines_ledger" FOREIGN KEY ("ledger_transaction_id")
      REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT`);
    await queryRunner.query(`CREATE INDEX "IDX_sales_lines_ledger" ON "sales_lines" ("ledger_transaction_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sales_lines" DROP COLUMN "ledger_transaction_id"`);
    await queryRunner.query(`DROP TABLE "commission_rates"`);
    await queryRunner.query(`DROP TABLE "ledger_entries"`);
    await queryRunner.query(`DROP TABLE "ledger_transactions"`);
    await queryRunner.query(`DROP TABLE "ledger_accounts"`);
    await queryRunner.query(`DROP FUNCTION "ledger_entries_balance"`);
    await queryRunner.query(`DROP FUNCTION "ledger_only_grows"`);
  }
}
