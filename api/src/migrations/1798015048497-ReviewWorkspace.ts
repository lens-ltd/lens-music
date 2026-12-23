import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * VER-7, LIFE-7, ADMIN-3. Adds release history, the reason a release was sent
 * back, and the reviewer's claim.
 *
 * History starts now. For releases that already went through review, the last
 * submission and the last decision are carried over from the release itself;
 * earlier rounds were never kept. Reverting drops the history.
 */
export class ReviewWorkspace1798015048497 implements MigrationInterface {
    name = 'ReviewWorkspace1798015048497'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "release_status_changes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "release_id" uuid NOT NULL, "from_status" character varying(40) NOT NULL, "to_status" character varying(40) NOT NULL, "actor_id" uuid, "reason_code" character varying(60), "note" text, "checklist" jsonb, "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT clock_timestamp(), CONSTRAINT "PK_93903f08bb7eef5af584f58301e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_99de8a52530262c491646958b0" ON "release_status_changes" ("release_id", "occurred_at") `);
        await queryRunner.query(`ALTER TABLE "releases" ADD "review_reason_code" character varying(60)`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "review_claimed_by_id" uuid`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "review_claimed_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "releases" ADD CONSTRAINT "FK_cb7adb4d72189d156b6e7bcb063" FOREIGN KEY ("review_claimed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "release_status_changes" ADD CONSTRAINT "FK_a0b6d3008dd75624d3f7be9fabd" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "release_status_changes" ADD CONSTRAINT "FK_d843b476e63e64ffe0e0e9ee6c3" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`
            INSERT INTO "release_status_changes" ("release_id", "from_status", "to_status", "actor_id", "occurred_at")
            SELECT "id", 'VALIDATED', 'REVIEW', COALESCE("submitted_by_id", "created_by_id"), "submitted_at"
            FROM "releases" WHERE "submitted_at" IS NOT NULL
        `);
        await queryRunner.query(`
            INSERT INTO "release_status_changes" ("release_id", "from_status", "to_status", "actor_id", "note", "occurred_at")
            SELECT "id", 'REVIEW', CASE WHEN "review_notes" IS NULL THEN 'APPROVED' ELSE 'DRAFT' END,
                "reviewed_by_id", "review_notes", "reviewed_at"
            FROM "releases" WHERE "reviewed_at" IS NOT NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "release_status_changes" DROP CONSTRAINT "FK_d843b476e63e64ffe0e0e9ee6c3"`);
        await queryRunner.query(`ALTER TABLE "release_status_changes" DROP CONSTRAINT "FK_a0b6d3008dd75624d3f7be9fabd"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP CONSTRAINT "FK_cb7adb4d72189d156b6e7bcb063"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "review_claimed_at"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "review_claimed_by_id"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "review_reason_code"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_99de8a52530262c491646958b0"`);
        await queryRunner.query(`DROP TABLE "release_status_changes"`);
    }

}
