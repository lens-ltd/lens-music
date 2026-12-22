import { MigrationInterface, QueryRunner } from "typeorm";

export class DeliveryCore1797974064048 implements MigrationInterface {
    name = 'DeliveryCore1797974064048'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."delivery_partners_kind_enum" AS ENUM('MANUAL', 'DDEX_SFTP', 'REST')`);
        await queryRunner.query(`CREATE TABLE "delivery_partners" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "slug" character varying(100) NOT NULL, "name" character varying(255) NOT NULL, "kind" "public"."delivery_partners_kind_enum" NOT NULL, "ern_version" character varying(10), "recipient_dpid" character varying(50), "config" jsonb NOT NULL DEFAULT '{}', "secret_ref" character varying(255), "is_sandbox" boolean NOT NULL DEFAULT true, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_b7b835297d11d5ab986cbce63ef" UNIQUE ("slug"), CONSTRAINT "PK_282c55e1a8d521fe45bd419a191" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_routes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "store_id" uuid NOT NULL, "partner_id" uuid NOT NULL, "partner_store_code" character varying(100), "priority" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_163b8d24cd7ee7eb49b4106ca96" UNIQUE ("store_id", "partner_id"), CONSTRAINT "PK_8fe0cd0b965ffb6eb71fa3b7fe8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."partner_entity_maps_entity_type_enum" AS ENUM('LABEL', 'ARTIST', 'RELEASE', 'TRACK')`);
        await queryRunner.query(`CREATE TABLE "partner_entity_maps" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "partner_id" uuid NOT NULL, "entity_type" "public"."partner_entity_maps_entity_type_enum" NOT NULL, "entity_id" uuid NOT NULL, "partner_entity_id" character varying(255) NOT NULL, CONSTRAINT "UQ_661b04e04c420b3ae8e9fd54604" UNIQUE ("partner_id", "entity_type", "entity_id"), CONSTRAINT "PK_3e4db157040a556901247a69a1a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."delivery_events_source_enum" AS ENUM('ACK_FILE', 'WEBHOOK', 'POLL', 'SYSTEM', 'ADMIN', 'IMPORT')`);
        await queryRunner.query(`CREATE TABLE "delivery_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "delivery_id" uuid NOT NULL, "store_id" uuid, "source" "public"."delivery_events_source_enum" NOT NULL, "kind" character varying(50) NOT NULL, "message" text, "payload" jsonb, "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_19b3537a3e016d72733fa56f7a4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2188f7034aa6dcc21b9f46dbc6" ON "delivery_events" ("delivery_id", "occurred_at") `);
        await queryRunner.query(`CREATE TYPE "public"."deliveries_type_enum" AS ENUM('INSERT', 'UPDATE', 'TAKEDOWN')`);
        await queryRunner.query(`CREATE TYPE "public"."deliveries_status_enum" AS ENUM('QUEUED', 'BUILDING', 'SENDING', 'SENT', 'ACKNOWLEDGED', 'FAILED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "deliveries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "release_id" uuid NOT NULL, "partner_id" uuid NOT NULL, "type" "public"."deliveries_type_enum" NOT NULL, "status" "public"."deliveries_status_enum" NOT NULL DEFAULT 'QUEUED', "attempt" integer NOT NULL DEFAULT '0', "idempotency_key" character(64) NOT NULL, "store_ids" uuid array NOT NULL DEFAULT '{}', "message_id" character varying(255), "batch_id" character varying(100), "partner_release_id" character varying(255), "package_key" character varying(1024), "package_size_bytes" bigint, "error" jsonb, "queued_at" TIMESTAMP WITH TIME ZONE, "sent_at" TIMESTAMP WITH TIME ZONE, "acknowledged_at" TIMESTAMP WITH TIME ZONE, "requested_by_id" uuid, CONSTRAINT "UQ_4c4d00f6b3dcf1dd8ffab2bec36" UNIQUE ("idempotency_key"), CONSTRAINT "PK_a6ef225c5c5f0974e503bfb731f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_3235c9c06d9d3028a11ec8081d" ON "deliveries" ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_7afb3fcd0054c012aa30d58d7b" ON "deliveries" ("release_id", "partner_id") `);
        await queryRunner.query(`ALTER TABLE "release_stores" ADD "delivery_id" uuid`);
        await queryRunner.query(`ALTER TABLE "release_stores" ADD "delivery_message" text`);
        await queryRunner.query(`ALTER TABLE "release_stores" ADD "store_url" character varying(1024)`);
        await queryRunner.query(`ALTER TABLE "release_stores" ADD "live_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "release_stores" ADD "taken_down_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "cover_art_checksum_md5" character(32)`);
        await queryRunner.query(`ALTER TYPE "public"."release_stores_delivery_status_enum" RENAME TO "release_stores_delivery_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."release_stores_delivery_status_enum" AS ENUM('PENDING', 'QUEUED', 'IN_PROGRESS', 'DELIVERED', 'LIVE', 'FAILED', 'TAKEDOWN_REQUESTED', 'TAKEN_DOWN')`);
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" TYPE "public"."release_stores_delivery_status_enum" USING "delivery_status"::"text"::"public"."release_stores_delivery_status_enum"`);
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" SET DEFAULT 'PENDING'`);
        await queryRunner.query(`DROP TYPE "public"."release_stores_delivery_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "delivery_partners" ADD CONSTRAINT "FK_e24bbeb65144d0d7180bdbf3f1c" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "delivery_partners" ADD CONSTRAINT "FK_8c12bea7227b2315809ecdae009" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "store_routes" ADD CONSTRAINT "FK_ff9c009d5f413f50696f9b3578f" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "store_routes" ADD CONSTRAINT "FK_d8e2fc722a78a7ff4911edd6f8f" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "store_routes" ADD CONSTRAINT "FK_06604252b138eb7e52d65f6dc30" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "store_routes" ADD CONSTRAINT "FK_453898ad1669af0802085418136" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" ADD CONSTRAINT "FK_dd5083e736c53b7dde4a9ebd80c" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" ADD CONSTRAINT "FK_878e40153877d903565e7b3242f" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" ADD CONSTRAINT "FK_8fed2773bf9ec64f4af07538706" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "delivery_events" ADD CONSTRAINT "FK_85eebe9fbb5862b635954bcd8a9" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "delivery_events" ADD CONSTRAINT "FK_e3b37a3314b5a9d547cf683b150" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "delivery_events" ADD CONSTRAINT "FK_d9cf33d8c908fabd73d16247a02" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "delivery_events" ADD CONSTRAINT "FK_0dc0f29c6e262bac1bca22d91a7" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_ba5be3c22deae7728812785d9a5" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_25292799d771fd1b956054e78a3" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_777d1413fe2ed0a07c8ed3f6a41" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_4cd9703b6486f9a2024d8444193" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "deliveries" ADD CONSTRAINT "FK_c831809f68e93c2e55d5d1355a8" FOREIGN KEY ("requested_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);

        // Every store is reached through a partner. Until a real one is
        // signed, that is the manual partner: a package an admin uploads.
        await queryRunner.query(`
            INSERT INTO "delivery_partners" ("slug", "name", "kind", "ern_version", "is_sandbox", "is_active")
            VALUES ('manual', 'Manual upload', 'MANUAL', '4.3', true, true)
            ON CONFLICT ("slug") DO NOTHING
        `);
        await queryRunner.query(`
            INSERT INTO "store_routes" ("store_id", "partner_id", "priority", "is_active")
            SELECT s."id", p."id", 0, true
            FROM "stores" s CROSS JOIN "delivery_partners" p
            WHERE p."slug" = 'manual' AND s."is_active" = true
            ON CONFLICT ("store_id", "partner_id") DO NOTHING
        `);

        // A store that carried its own party id, protocol or endpoint keeps
        // them on an inactive partner of its own, so nothing entered by hand
        // is lost when the columns go.
        await queryRunner.query(`
            INSERT INTO "delivery_partners" ("slug", "name", "kind", "ern_version", "recipient_dpid", "config", "is_sandbox", "is_active")
            SELECT s."slug" || '-direct', s."name" || ' (direct)',
                   (CASE WHEN s."delivery_protocol"::text = 'API' THEN 'REST' ELSE 'DDEX_SFTP' END)::"delivery_partners_kind_enum",
                   '4.3', s."ddex_party_id",
                   jsonb_strip_nulls(jsonb_build_object('legacyProtocol', s."delivery_protocol"::text, 'legacyEndpoint', s."delivery_endpoint")),
                   true, false
            FROM "stores" s
            WHERE s."ddex_party_id" IS NOT NULL OR s."delivery_protocol" IS NOT NULL OR s."delivery_endpoint" IS NOT NULL
            ON CONFLICT ("slug") DO NOTHING
        `);
        await queryRunner.query(`
            INSERT INTO "store_routes" ("store_id", "partner_id", "priority", "is_active")
            SELECT s."id", p."id", 10, false
            FROM "stores" s JOIN "delivery_partners" p ON p."slug" = s."slug" || '-direct'
            WHERE s."ddex_party_id" IS NOT NULL OR s."delivery_protocol" IS NOT NULL OR s."delivery_endpoint" IS NOT NULL
            ON CONFLICT ("store_id", "partner_id") DO NOTHING
        `);

        await queryRunner.query(`ALTER TABLE "stores" DROP COLUMN "delivery_protocol"`);
        await queryRunner.query(`DROP TYPE "public"."stores_delivery_protocol_enum"`);
        await queryRunner.query(`ALTER TABLE "stores" DROP COLUMN "ddex_party_id"`);
        await queryRunner.query(`ALTER TABLE "stores" DROP COLUMN "delivery_endpoint"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_c831809f68e93c2e55d5d1355a8"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_4cd9703b6486f9a2024d8444193"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_777d1413fe2ed0a07c8ed3f6a41"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_25292799d771fd1b956054e78a3"`);
        await queryRunner.query(`ALTER TABLE "deliveries" DROP CONSTRAINT "FK_ba5be3c22deae7728812785d9a5"`);
        await queryRunner.query(`ALTER TABLE "delivery_events" DROP CONSTRAINT "FK_0dc0f29c6e262bac1bca22d91a7"`);
        await queryRunner.query(`ALTER TABLE "delivery_events" DROP CONSTRAINT "FK_d9cf33d8c908fabd73d16247a02"`);
        await queryRunner.query(`ALTER TABLE "delivery_events" DROP CONSTRAINT "FK_e3b37a3314b5a9d547cf683b150"`);
        await queryRunner.query(`ALTER TABLE "delivery_events" DROP CONSTRAINT "FK_85eebe9fbb5862b635954bcd8a9"`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" DROP CONSTRAINT "FK_8fed2773bf9ec64f4af07538706"`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" DROP CONSTRAINT "FK_878e40153877d903565e7b3242f"`);
        await queryRunner.query(`ALTER TABLE "partner_entity_maps" DROP CONSTRAINT "FK_dd5083e736c53b7dde4a9ebd80c"`);
        await queryRunner.query(`ALTER TABLE "store_routes" DROP CONSTRAINT "FK_453898ad1669af0802085418136"`);
        await queryRunner.query(`ALTER TABLE "store_routes" DROP CONSTRAINT "FK_06604252b138eb7e52d65f6dc30"`);
        await queryRunner.query(`ALTER TABLE "store_routes" DROP CONSTRAINT "FK_d8e2fc722a78a7ff4911edd6f8f"`);
        await queryRunner.query(`ALTER TABLE "store_routes" DROP CONSTRAINT "FK_ff9c009d5f413f50696f9b3578f"`);
        await queryRunner.query(`ALTER TABLE "delivery_partners" DROP CONSTRAINT "FK_8c12bea7227b2315809ecdae009"`);
        await queryRunner.query(`ALTER TABLE "delivery_partners" DROP CONSTRAINT "FK_e24bbeb65144d0d7180bdbf3f1c"`);
        await queryRunner.query(`CREATE TYPE "public"."release_stores_delivery_status_enum_old" AS ENUM('PENDING', 'IN_PROGRESS', 'DELIVERED', 'FAILED')`);
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" DROP DEFAULT`);
        // The old enum has four values: fold the new ones into the nearest.
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" TYPE "public"."release_stores_delivery_status_enum_old" USING (CASE "delivery_status"::"text" WHEN 'QUEUED' THEN 'PENDING' WHEN 'LIVE' THEN 'DELIVERED' WHEN 'TAKEDOWN_REQUESTED' THEN 'DELIVERED' WHEN 'TAKEN_DOWN' THEN 'DELIVERED' ELSE "delivery_status"::"text" END)::"public"."release_stores_delivery_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "release_stores" ALTER COLUMN "delivery_status" SET DEFAULT 'PENDING'`);
        await queryRunner.query(`DROP TYPE "public"."release_stores_delivery_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."release_stores_delivery_status_enum_old" RENAME TO "release_stores_delivery_status_enum"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "cover_art_checksum_md5"`);
        await queryRunner.query(`ALTER TABLE "release_stores" DROP COLUMN "taken_down_at"`);
        await queryRunner.query(`ALTER TABLE "release_stores" DROP COLUMN "live_at"`);
        await queryRunner.query(`ALTER TABLE "release_stores" DROP COLUMN "store_url"`);
        await queryRunner.query(`ALTER TABLE "release_stores" DROP COLUMN "delivery_message"`);
        await queryRunner.query(`ALTER TABLE "release_stores" DROP COLUMN "delivery_id"`);
        await queryRunner.query(`ALTER TABLE "stores" ADD "delivery_endpoint" character varying(1024)`);
        await queryRunner.query(`ALTER TABLE "stores" ADD "ddex_party_id" character varying(50)`);
        await queryRunner.query(`CREATE TYPE "public"."stores_delivery_protocol_enum" AS ENUM('SFTP', 'HTTPS', 'API')`);
        await queryRunner.query(`ALTER TABLE "stores" ADD "delivery_protocol" "public"."stores_delivery_protocol_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7afb3fcd0054c012aa30d58d7b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3235c9c06d9d3028a11ec8081d"`);
        await queryRunner.query(`DROP TABLE "deliveries"`);
        await queryRunner.query(`DROP TYPE "public"."deliveries_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."deliveries_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2188f7034aa6dcc21b9f46dbc6"`);
        await queryRunner.query(`DROP TABLE "delivery_events"`);
        await queryRunner.query(`DROP TYPE "public"."delivery_events_source_enum"`);
        await queryRunner.query(`DROP TABLE "partner_entity_maps"`);
        await queryRunner.query(`DROP TYPE "public"."partner_entity_maps_entity_type_enum"`);
        await queryRunner.query(`DROP TABLE "store_routes"`);
        await queryRunner.query(`DROP TABLE "delivery_partners"`);
        await queryRunner.query(`DROP TYPE "public"."delivery_partners_kind_enum"`);
    }

}
