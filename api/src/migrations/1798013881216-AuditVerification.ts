import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * RBAC-10, VER-1, VER-2, VER-6.
 *
 * Adds the audit log, verification requests and email confirmation.
 *
 * Data it changes:
 * - Every contributor that is verified, waiting, or was turned down gets one
 *   verification request that says so, carrying the reviewer and date that
 *   used to sit on the contributor. Contributors turned down under the old
 *   flow move from NOT_VERIFIED to REJECTED; nobody else changes status.
 * - Every existing user counts as having confirmed their email.
 *
 * Reverting drops the requests, the audit log and the confirmation state. It
 * puts the reviewer and date back on verified contributors, and turns
 * REJECTED and NEEDS_INFO back into NOT_VERIFIED.
 */
export class AuditVerification1798013881216 implements MigrationInterface {
    name = 'AuditVerification1798013881216'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "contributors" DROP CONSTRAINT "FK_d76f8c2d9217a822dc4a8b9dbee"`);
        await queryRunner.query(`CREATE TYPE "public"."contributor_verification_requests_status_enum" AS ENUM('PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED')`);
        await queryRunner.query(`CREATE TABLE "contributor_verification_requests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "contributor_id" uuid NOT NULL, "requested_by_id" uuid, "status" "public"."contributor_verification_requests_status_enum" NOT NULL DEFAULT 'PENDING', "links" jsonb NOT NULL DEFAULT '[]', "note" text, "reviewed_by_id" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, "reason_code" character varying(60), "reason_note" text, "claimed_by_id" uuid, "claimed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_8c4587afdbfd1e11cdc0afc7d5a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_44c8ee4ff7420ba989f01e7b33" ON "contributor_verification_requests" ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_32b96b5d3f0b6be9851314d9a9" ON "contributor_verification_requests" ("contributor_id", "created_at") `);
        await queryRunner.query(`CREATE TABLE "email_verification_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "user_id" uuid NOT NULL, "token_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_417a095bbed21c2369a6a01ab9a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c20ed35f3d31d486aabcd0564d" ON "email_verification_tokens" ("token_hash") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_fdcb77f72f529bf65c95d72a14" ON "email_verification_tokens" ("user_id") `);
        await queryRunner.query(`CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actor_id" uuid, "actor_email" character varying(320), "action" character varying(120) NOT NULL, "method" character varying(10) NOT NULL, "route" character varying(300) NOT NULL, "entity_type" character varying(60), "entity_id" character varying(64), "changes" jsonb, "params" jsonb, "ip" character varying(64), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2cd10fda8276bb995288acfbfb" ON "audit_logs" ("created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_177183f29f438c488b5e8510cd" ON "audit_logs" ("actor_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_cee5459245f652b75eb2759b4c" ON "audit_logs" ("action") `);
        await queryRunner.query(`CREATE INDEX "IDX_7421efc125d95e413657efa3c6" ON "audit_logs" ("entity_type", "entity_id") `);
        await queryRunner.query(`
            INSERT INTO "contributor_verification_requests"
                ("contributor_id", "requested_by_id", "created_by_id", "status", "note",
                 "reviewed_by_id", "reviewed_at", "reason_code", "created_at", "updated_at")
            SELECT c."id", c."created_by_id", c."created_by_id",
                (CASE c."verification_status"::text
                    WHEN 'VERIFIED' THEN 'APPROVED'
                    WHEN 'PENDING_VERIFICATION' THEN 'PENDING'
                    ELSE 'REJECTED' END)::"public"."contributor_verification_requests_status_enum",
                'Carried over from before verification requests existed.',
                CASE WHEN c."verification_status"::text = 'PENDING_VERIFICATION' THEN NULL ELSE c."verified_by_id" END,
                CASE WHEN c."verification_status"::text = 'PENDING_VERIFICATION' THEN NULL ELSE COALESCE(c."verified_at", c."updated_at") END,
                CASE c."verification_status"::text
                    WHEN 'VERIFIED' THEN 'KNOWN_TO_LENS'
                    WHEN 'PENDING_VERIFICATION' THEN NULL
                    ELSE 'INSUFFICIENT_EVIDENCE' END,
                c."updated_at", c."updated_at"
            FROM "contributors" c
            WHERE c."verification_status"::text IN ('VERIFIED', 'PENDING_VERIFICATION')
               OR (c."verification_status"::text = 'NOT_VERIFIED' AND c."verified_by_id" IS NOT NULL)
        `);
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "verified_by_id"`);
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "verified_at"`);
        await queryRunner.query(`ALTER TABLE "user" ADD "email_verified_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TYPE "public"."contributors_verification_status_enum" RENAME TO "contributors_verification_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."contributors_verification_status_enum" AS ENUM('PENDING', 'VERIFIED', 'NOT_VERIFIED', 'PENDING_VERIFICATION', 'NEEDS_INFO', 'REJECTED')`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" TYPE "public"."contributors_verification_status_enum" USING "verification_status"::"text"::"public"."contributors_verification_status_enum"`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" SET DEFAULT 'NOT_VERIFIED'`);
        await queryRunner.query(`DROP TYPE "public"."contributors_verification_status_enum_old"`);
        await queryRunner.query(`
            UPDATE "contributors" c SET "verification_status" = 'REJECTED'
            WHERE c."verification_status" = 'NOT_VERIFIED'
              AND EXISTS (SELECT 1 FROM "contributor_verification_requests" r
                          WHERE r."contributor_id" = c."id" AND r."status" = 'REJECTED')
        `);
        await queryRunner.query(`UPDATE "user" SET "email_verified_at" = "created_at" WHERE "email_verified_at" IS NULL`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_c0554b4a90467a43d79f12af5cf" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_68fba7c23333125b4d54d34b63b" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_a868ffe88632021ebf8dd0af3d2" FOREIGN KEY ("contributor_id") REFERENCES "contributors"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_e2448c967e17f28d6fd6d1a5797" FOREIGN KEY ("requested_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_5f027761cbea0ce3897076e3898" FOREIGN KEY ("reviewed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" ADD CONSTRAINT "FK_bb2b4906a25c2d36e2700487e4d" FOREIGN KEY ("claimed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "FK_c550074b8e6666413f8521f8f2b" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "FK_d4b647ad2a3cad87d584f7db7d7" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "FK_d4b647ad2a3cad87d584f7db7d7"`);
        await queryRunner.query(`ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "FK_c550074b8e6666413f8521f8f2b"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_bb2b4906a25c2d36e2700487e4d"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_5f027761cbea0ce3897076e3898"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_e2448c967e17f28d6fd6d1a5797"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_a868ffe88632021ebf8dd0af3d2"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_68fba7c23333125b4d54d34b63b"`);
        await queryRunner.query(`ALTER TABLE "contributor_verification_requests" DROP CONSTRAINT "FK_c0554b4a90467a43d79f12af5cf"`);
        await queryRunner.query(`UPDATE "contributors" SET "verification_status" = 'NOT_VERIFIED' WHERE "verification_status" IN ('REJECTED', 'NEEDS_INFO')`);
        await queryRunner.query(`CREATE TYPE "public"."contributors_verification_status_enum_old" AS ENUM('PENDING', 'VERIFIED', 'NOT_VERIFIED', 'PENDING_VERIFICATION')`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" TYPE "public"."contributors_verification_status_enum_old" USING "verification_status"::"text"::"public"."contributors_verification_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "contributors" ALTER COLUMN "verification_status" SET DEFAULT 'NOT_VERIFIED'`);
        await queryRunner.query(`DROP TYPE "public"."contributors_verification_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."contributors_verification_status_enum_old" RENAME TO "contributors_verification_status_enum"`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "email_verified_at"`);
        await queryRunner.query(`ALTER TABLE "contributors" ADD "verified_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "contributors" ADD "verified_by_id" uuid`);
        await queryRunner.query(`
            UPDATE "contributors" c SET "verified_by_id" = r."reviewed_by_id", "verified_at" = r."reviewed_at"
            FROM (SELECT DISTINCT ON ("contributor_id") "contributor_id", "reviewed_by_id", "reviewed_at"
                  FROM "contributor_verification_requests" WHERE "status" = 'APPROVED'
                  ORDER BY "contributor_id", "created_at" DESC) r
            WHERE r."contributor_id" = c."id" AND c."verification_status" = 'VERIFIED'
        `);
        await queryRunner.query(`DROP INDEX "public"."IDX_7421efc125d95e413657efa3c6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cee5459245f652b75eb2759b4c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_177183f29f438c488b5e8510cd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2cd10fda8276bb995288acfbfb"`);
        await queryRunner.query(`DROP TABLE "audit_logs"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fdcb77f72f529bf65c95d72a14"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c20ed35f3d31d486aabcd0564d"`);
        await queryRunner.query(`DROP TABLE "email_verification_tokens"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_32b96b5d3f0b6be9851314d9a9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_44c8ee4ff7420ba989f01e7b33"`);
        await queryRunner.query(`DROP TABLE "contributor_verification_requests"`);
        await queryRunner.query(`DROP TYPE "public"."contributor_verification_requests_status_enum"`);
        await queryRunner.query(`ALTER TABLE "contributors" ADD CONSTRAINT "FK_d76f8c2d9217a822dc4a8b9dbee" FOREIGN KEY ("verified_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    }

}
