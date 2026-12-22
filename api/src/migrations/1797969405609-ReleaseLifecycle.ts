import { MigrationInterface, QueryRunner } from "typeorm";

export class ReleaseLifecycle1797969405609 implements MigrationInterface {
    name = 'ReleaseLifecycle1797969405609'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "releases" ADD "submitted_by_id" uuid`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "submitted_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "deleted_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TYPE "public"."releases_status_enum" RENAME TO "releases_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."releases_status_enum" AS ENUM('DRAFT', 'VALIDATED', 'REVIEW', 'APPROVED', 'DELIVERING', 'DELIVERED', 'LIVE', 'TAKEDOWN_REQUESTED', 'TAKENDOWN')`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" TYPE "public"."releases_status_enum" USING "status"::"text"::"public"."releases_status_enum"`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" SET DEFAULT 'DRAFT'`);
        await queryRunner.query(`DROP TYPE "public"."releases_status_enum_old"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."releases_status_enum_old" AS ENUM('DRAFT', 'VALIDATED', 'REVIEW', 'APPROVED', 'DELIVERED', 'LIVE', 'TAKENDOWN')`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" TYPE "public"."releases_status_enum_old" USING "status"::"text"::"public"."releases_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "releases" ALTER COLUMN "status" SET DEFAULT 'DRAFT'`);
        await queryRunner.query(`DROP TYPE "public"."releases_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."releases_status_enum_old" RENAME TO "releases_status_enum"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "deleted_at"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "submitted_at"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "submitted_by_id"`);
    }

}
