import { MigrationInterface, QueryRunner } from 'typeorm';

/** REST-1. The webhook events already handled, per partner. */
export class PartnerWebhookEvents1798033000000 implements MigrationInterface {
  name = 'PartnerWebhookEvents1798033000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "partner_webhook_events" (
        "partner_id" uuid NOT NULL,
        "event_id" character varying(255) NOT NULL,
        "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_partner_webhook_events" PRIMARY KEY ("partner_id", "event_id"),
        CONSTRAINT "FK_partner_webhook_events_partner" FOREIGN KEY ("partner_id")
          REFERENCES "delivery_partners"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_partner_webhook_events_received_at" ON "partner_webhook_events" ("received_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "partner_webhook_events"`);
  }
}
