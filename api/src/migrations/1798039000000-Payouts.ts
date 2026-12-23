import { MigrationInterface, QueryRunner } from 'typeorm';

/** MONEY-7. Requests to be paid, and what became of them. */
export class Payouts1798039000000 implements MigrationInterface {
  name = 'Payouts1798039000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payouts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "workspace_id" uuid NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'REQUESTED',
        "currency" character(3) NOT NULL,
        "amount_minor" bigint NOT NULL,
        "paid_currency" character(3) NOT NULL,
        "paid_minor" bigint,
        "rate" numeric(24,12),
        "provider" character varying(20) NOT NULL,
        "reference" character varying(255),
        "reason" character varying(500),
        "requested_by_id" uuid NOT NULL,
        "approved_by_id" uuid,
        "conversion_id" uuid,
        "transaction_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "closed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_payouts" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_payouts_amount" CHECK ("amount_minor" > 0),
        CONSTRAINT "CHK_payouts_two_people" CHECK ("approved_by_id" <> "requested_by_id"),
        CONSTRAINT "FK_payouts_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_payouts_conversion" FOREIGN KEY ("conversion_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_payouts_transaction" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_payouts_workspace" ON "payouts" ("workspace_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_payouts_status" ON "payouts" ("status", "created_at")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_payouts_open" ON "payouts" ("workspace_id") WHERE "status" = 'REQUESTED'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payouts"`);
  }
}
