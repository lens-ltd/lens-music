import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Wizard v2 (phase 2): territory mode, automatic stores and dates, the rights
 * confirmation, generated deals, server-side audio facts, and the UPC pool and
 * ISRC sequence. The six-column unique constraint on releases goes: two artists
 * may release the same title on the same day.
 */
export class WizardV21797971869487 implements MigrationInterface {
    name = 'WizardV21797971869487'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "releases" DROP CONSTRAINT IF EXISTS "UQ_26022155c00e2b2b31b33aae0d9"`);
        await queryRunner.query(`CREATE TABLE "upc_pool" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "upc" character varying(14) NOT NULL, "assigned_release_id" uuid, "assigned_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_91fbcf8ff1691498cb9daaf6924" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_1a04034d8c3cb21f7ae4118a34" ON "upc_pool" ("upc") `);
        await queryRunner.query(`CREATE INDEX "IDX_82a56b34d0367175ffe974d459" ON "upc_pool" ("assigned_release_id") `);
        await queryRunner.query(`CREATE TABLE "isrc_sequences" ("country" character(2) NOT NULL, "registrant" character(3) NOT NULL, "year" smallint NOT NULL, "last_value" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_c2ad61ef9dbd14c78d9e4194c37" PRIMARY KEY ("country", "registrant", "year"))`);
        await queryRunner.query(`ALTER TABLE "deals" ADD "generated" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE TYPE "public"."releases_territory_mode_enum" AS ENUM('WORLDWIDE', 'INCLUDE', 'EXCLUDE')`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "territory_mode" "public"."releases_territory_mode_enum" NOT NULL DEFAULT 'WORLDWIDE'`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "auto_add_new_stores" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "release_asap" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "rights_confirmed_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "rights_confirmed_by_id" uuid`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "agreement_version" character varying(32)`);
        await queryRunner.query(`ALTER TABLE "audio_files" ADD "checksum_md5" character(32)`);
        await queryRunner.query(`ALTER TABLE "audio_files" ADD "original_filename" character varying(512)`);
        await queryRunner.query(`ALTER TABLE "audio_files" ADD "probed_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "audio_files" ADD "probe_error" character varying(500)`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "title" SET DEFAULT ''`);
        // Releases that exist were set up by hand: keep their country list, their
        // store selection and their date as they are.
        await queryRunner.query(`UPDATE "releases" SET "territory_mode" = 'INCLUDE' WHERE jsonb_typeof("territories") = 'array' AND jsonb_array_length("territories") > 0`);
        await queryRunner.query(`UPDATE "releases" SET "auto_add_new_stores" = false WHERE EXISTS (SELECT 1 FROM "release_stores" rs WHERE rs."release_id" = "releases"."id")`);
        await queryRunner.query(`UPDATE "releases" SET "release_asap" = false WHERE "digital_release_date" IS NOT NULL`);
        // "LNS…" values were placeholders, never real UPCs (ID-1).
        await queryRunner.query(`UPDATE "releases" SET "upc" = NULL WHERE "upc" IS NOT NULL AND "upc" !~ '^[0-9]{12,13}$'`);
        await queryRunner.query(`ALTER TABLE "upc_pool" ADD CONSTRAINT "FK_83d95ef80bbb954ba34acec5285" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "upc_pool" ADD CONSTRAINT "FK_78128b1f7ef9c1717662a48cf1d" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "upc_pool" DROP CONSTRAINT "FK_78128b1f7ef9c1717662a48cf1d"`);
        await queryRunner.query(`ALTER TABLE "upc_pool" DROP CONSTRAINT "FK_83d95ef80bbb954ba34acec5285"`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "title" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "audio_files" DROP COLUMN "probe_error"`);
        await queryRunner.query(`ALTER TABLE "audio_files" DROP COLUMN "probed_at"`);
        await queryRunner.query(`ALTER TABLE "audio_files" DROP COLUMN "original_filename"`);
        await queryRunner.query(`ALTER TABLE "audio_files" DROP COLUMN "checksum_md5"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "agreement_version"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "rights_confirmed_by_id"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "rights_confirmed_at"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "release_asap"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "auto_add_new_stores"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "territory_mode"`);
        await queryRunner.query(`DROP TYPE "public"."releases_territory_mode_enum"`);
        await queryRunner.query(`ALTER TABLE "deals" DROP COLUMN "generated"`);
        await queryRunner.query(`DROP TABLE "isrc_sequences"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_82a56b34d0367175ffe974d459"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1a04034d8c3cb21f7ae4118a34"`);
        await queryRunner.query(`DROP TABLE "upc_pool"`);
        await queryRunner.query(`ALTER TABLE "releases" ADD CONSTRAINT "UQ_26022155c00e2b2b31b33aae0d9" UNIQUE ("title", "version", "production_year", "original_release_date", "digital_release_date", "preorder_date")`);
    }

}
