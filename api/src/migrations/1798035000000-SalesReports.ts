import { MigrationInterface, QueryRunner } from 'typeorm';

/** RPT-1. Sales reports from partners and their lines. */
export class SalesReports1798035000000 implements MigrationInterface {
  name = 'SalesReports1798035000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "report_files" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "partner_id" uuid NOT NULL,
        "name" character varying(255) NOT NULL,
        "sha256" character(64) NOT NULL,
        "size_bytes" bigint NOT NULL,
        "storage_key" character varying(255) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'WAITING',
        "message_id" character varying(255),
        "file_number" integer,
        "period_start" date,
        "period_end" date,
        "line_count" integer NOT NULL DEFAULT 0,
        "matched_count" integer NOT NULL DEFAULT 0,
        "issues" jsonb NOT NULL DEFAULT '[]',
        "uploaded_by_id" uuid,
        "imported_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_report_files" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_report_files_sha256" UNIQUE ("sha256"),
        CONSTRAINT "FK_report_files_partner" FOREIGN KEY ("partner_id")
          REFERENCES "delivery_partners"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_report_files_created_at" ON "report_files" ("created_at")`);
    await queryRunner.query(`
      CREATE TABLE "sales_lines" (
        "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
        "report_file_id" uuid NOT NULL,
        "row_number" integer NOT NULL,
        "isrc" character varying(12),
        "upc" character varying(14),
        "title" character varying(500),
        "artist" character varying(500),
        "store" character varying(255) NOT NULL,
        "territory" character varying(20) NOT NULL,
        "sale_date" date NOT NULL,
        "use_type" character varying(60) NOT NULL,
        "commercial_model" character varying(60) NOT NULL,
        "units" numeric(30,12) NOT NULL,
        "currency" character(3) NOT NULL,
        "gross_minor" numeric(34,12) NOT NULL,
        "net_minor" numeric(34,12) NOT NULL,
        "track_id" uuid,
        "release_id" uuid,
        CONSTRAINT "PK_sales_lines" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sales_lines_report" FOREIGN KEY ("report_file_id") REFERENCES "report_files"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_sales_lines_track" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_sales_lines_release" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_sales_lines_report_row" ON "sales_lines" ("report_file_id", "row_number")`);
    await queryRunner.query(`CREATE INDEX "IDX_sales_lines_track" ON "sales_lines" ("track_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_sales_lines_release" ON "sales_lines" ("release_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "sales_lines"`);
    await queryRunner.query(`DROP TABLE "report_files"`);
  }
}
