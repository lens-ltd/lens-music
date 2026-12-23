import { MigrationInterface, QueryRunner } from 'typeorm';

/** DDEX-10. The files partners leave for Lens, kept as they came. */
export class PartnerInboundFiles1798034000000 implements MigrationInterface {
  name = 'PartnerInboundFiles1798034000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "partner_inbound_files" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "partner_id" uuid NOT NULL,
        "name" character varying(255) NOT NULL,
        "sha256" character(64) NOT NULL,
        "size_bytes" integer NOT NULL,
        "modified_at" integer NOT NULL,
        "content" bytea NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'RECEIVED',
        "error" text,
        "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_partner_inbound_files" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_partner_inbound_files_version" UNIQUE ("partner_id", "name", "sha256"),
        CONSTRAINT "FK_partner_inbound_files_partner" FOREIGN KEY ("partner_id")
          REFERENCES "delivery_partners"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_partner_inbound_files_status" ON "partner_inbound_files" ("status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "partner_inbound_files"`);
  }
}
