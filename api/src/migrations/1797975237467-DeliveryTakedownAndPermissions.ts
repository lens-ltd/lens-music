import { MigrationInterface, QueryRunner } from "typeorm";

export class DeliveryTakedownAndPermissions1797975237467 implements MigrationInterface {
    name = 'DeliveryTakedownAndPermissions1797975237467'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "releases" ADD "takedown_requested_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "takedown_requested_by_id" uuid`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "takedown_reason" text`);

        // The permissions the delivery endpoints ask for. Seeds add them on a
        // fresh database; this gives them to the roles of an existing one, so
        // nobody loses a page on deploy.
        const grants: Record<string, string[]> = {
            READ_DELIVERY: ['SUPER_ADMIN', 'ADMIN', 'REVIEWER'],
            MANAGE_DELIVERY: ['SUPER_ADMIN', 'ADMIN'],
            MANAGE_PARTNERS: ['SUPER_ADMIN', 'ADMIN'],
            MANAGE_DEALS: ['SUPER_ADMIN', 'ADMIN'],
            REQUEST_TAKEDOWN: ['SUPER_ADMIN', 'ADMIN', 'GENERAL_USER'],
            APPROVE_TAKEDOWN: ['SUPER_ADMIN', 'ADMIN'],
        };
        for (const [permission, roles] of Object.entries(grants)) {
            await queryRunner.query(
                `INSERT INTO "permissions" ("name") VALUES ($1) ON CONFLICT ("name") DO NOTHING`,
                [permission],
            );
            await queryRunner.query(
                `INSERT INTO "role_permissions" ("role_id", "permission_id")
                 SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
                 WHERE p."name" = $1 AND r."name" = ANY($2)
                 ON CONFLICT ("role_id", "permission_id") DO NOTHING`,
                [permission, roles],
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "takedown_reason"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "takedown_requested_by_id"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "takedown_requested_at"`);
    }

}
