import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * RBAC-1, RBAC-5, RBAC-6: a user holds any number of roles, and the four broad
 * roles become eight small ones.
 *
 * What this does to existing data:
 * - GENERAL_USER is renamed ARTIST; its holders keep it.
 * - Holders of REVIEWER get REVIEWER and VERIFIER.
 * - Holders of ADMIN get ARTIST, REVIEWER, VERIFIER, OPERATIONS and USER_ADMIN,
 *   and the ADMIN role is deleted.
 * - SUPER_ADMIN and custom roles stay with their holders.
 * - System roles get the permissions listed below. Custom roles keep theirs,
 *   with the retired permissions swapped for the ones that replace them.
 *
 * The role definitions are written out here on purpose: a migration must keep
 * doing the same thing after the constants change.
 */
export class ManyRolesPerUser1798012375150 implements MigrationInterface {
    name = 'ManyRolesPerUser1798012375150'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "user_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "role_id" uuid NOT NULL, "assigned_by_id" uuid, "assigned_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_23ed6f04fe43066df08379fd034" UNIQUE ("user_id", "role_id"), CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_87b8888186ca9769c960e92687" ON "user_roles" ("user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b23c65e50a758245a33ee35fda" ON "user_roles" ("role_id") `);
        await queryRunner.query(`ALTER TABLE "roles" ADD "is_system" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "user_invitations" ADD "role_ids" uuid array NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "user_roles" ADD CONSTRAINT "FK_87b8888186ca9769c960e926870" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_roles" ADD CONSTRAINT "FK_b23c65e50a758245a33ee35fda1" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_roles" ADD CONSTRAINT "FK_9e5850a29fcce99b277859f3dba" FOREIGN KEY ("assigned_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

        const systemRoles: Array<{ name: string; description: string; permissions: string[] | 'ALL' }> = [
            { name: 'ARTIST', description: 'Releases music: own releases, tracks, lyrics, contributors and labels.', permissions: ['UPDATE_OWN_PROFILE', 'CREATE_RELEASE', 'READ_RELEASE', 'UPDATE_RELEASE', 'DELETE_RELEASE', 'ASSIGN_RELEASE_STORE', 'REQUEST_TAKEDOWN', 'CREATE_TRACK', 'READ_TRACK', 'UPDATE_TRACK', 'DELETE_TRACK', 'CREATE_LYRICS', 'READ_LYRICS', 'UPDATE_LYRICS', 'DELETE_LYRICS', 'SYNC_LYRICS', 'CREATE_CONTRIBUTOR', 'READ_CONTRIBUTOR', 'UPDATE_CONTRIBUTOR', 'DELETE_CONTRIBUTOR', 'READ_LABEL', 'MANAGE_LABEL', 'READ_STORE', 'READ_GENRE', 'READ_EARNINGS'] },
            { name: 'REVIEWER', description: 'Reviews submitted releases and approves or rejects them.', permissions: ['UPDATE_OWN_PROFILE', 'READ_RELEASE', 'REVIEW_RELEASE', 'APPROVE_RELEASE', 'REJECT_RELEASE', 'READ_TRACK', 'READ_LYRICS', 'READ_LABEL', 'READ_CONTRIBUTOR', 'READ_ALL_CONTRIBUTORS', 'READ_STORE', 'READ_GENRE', 'READ_DELIVERY'] },
            { name: 'VERIFIER', description: 'Decides contributor verification requests.', permissions: ['UPDATE_OWN_PROFILE', 'READ_CONTRIBUTOR', 'READ_ALL_CONTRIBUTORS', 'VERIFY_CONTRIBUTOR'] },
            { name: 'OPERATIONS', description: 'Delivery, partners, stores, genres and takedown approval, across every release.', permissions: ['UPDATE_OWN_PROFILE', 'READ_RELEASE', 'MANAGE_ALL_RELEASES', 'READ_TRACK', 'READ_LYRICS', 'READ_LABEL', 'READ_CONTRIBUTOR', 'READ_ALL_CONTRIBUTORS', 'ASSIGN_CONTRIBUTOR_MANAGER', 'READ_DELIVERY', 'MANAGE_DELIVERY', 'MANAGE_PARTNERS', 'MANAGE_DEALS', 'APPROVE_TAKEDOWN', 'READ_STORE', 'UPDATE_STORE', 'CREATE_GENRE', 'READ_GENRE', 'UPDATE_GENRE', 'DELETE_GENRE'] },
            { name: 'FINANCE', description: 'Reports, earnings and payouts.', permissions: ['UPDATE_OWN_PROFILE', 'READ_RELEASE', 'READ_REPORTS', 'IMPORT_REPORTS', 'READ_EARNINGS', 'MANAGE_PAYOUTS'] },
            { name: 'USER_ADMIN', description: 'Users and invitations, and giving roles to users.', permissions: ['UPDATE_OWN_PROFILE', 'CREATE_USER', 'READ_USER', 'UPDATE_USER', 'DELETE_USER', 'CREATE_INVITATION', 'READ_INVITATION', 'APPROVE_INVITATION', 'REVOKE_INVITATION', 'READ_ROLE', 'ASSIGN_ROLE', 'READ_AUDIT_LOG'] },
            { name: 'ROLE_ADMIN', description: 'Creates and edits roles and their permissions.', permissions: ['UPDATE_OWN_PROFILE', 'READ_USER', 'READ_ROLE', 'MANAGE_ROLE', 'READ_AUDIT_LOG'] },
            { name: 'SUPER_ADMIN', description: 'Holds every permission.', permissions: 'ALL' },
        ];
        const newPermissions = [
            'READ_LABEL', 'MANAGE_LABEL', 'READ_REPORTS', 'IMPORT_REPORTS', 'READ_EARNINGS',
            'MANAGE_PAYOUTS', 'READ_AUDIT_LOG', 'ASSIGN_ROLE', 'MANAGE_ROLE', 'READ_ALL_CONTRIBUTORS',
        ];
        // Old permission -> the one that now guards the same endpoints. Applied
        // to custom roles so that nobody loses a page they could open before.
        const carriedOver: Array<[string, string]> = [
            ['CREATE_ROLE', 'MANAGE_ROLE'],
            ['UPDATE_ROLE', 'MANAGE_ROLE'],
            ['DELETE_ROLE', 'MANAGE_ROLE'],
            ['GENERATE_DDEX', 'MANAGE_DELIVERY'],
            ['UPDATE_USER', 'ASSIGN_ROLE'],
            ['READ_RELEASE', 'READ_LABEL'],
            ['UPDATE_RELEASE', 'MANAGE_LABEL'],
        ];
        const retired = ['CREATE_ROLE', 'UPDATE_ROLE', 'DELETE_ROLE', 'GENERATE_DDEX'];
        const systemNames = systemRoles.map((role) => role.name);

        for (const permission of newPermissions) {
            await queryRunner.query(
                `INSERT INTO "permissions" ("name") VALUES ($1) ON CONFLICT ("name") DO NOTHING`,
                [permission],
            );
        }

        // Roles: rename, create the missing ones, mark them as system roles.
        await queryRunner.query(
            `UPDATE "roles" SET "name" = 'ARTIST'
             WHERE "name" = 'GENERAL_USER' AND NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'ARTIST')`,
        );
        for (const role of systemRoles) {
            await queryRunner.query(
                `INSERT INTO "roles" ("name", "description") VALUES ($1, $2) ON CONFLICT ("name") DO NOTHING`,
                [role.name, role.description],
            );
            await queryRunner.query(
                `UPDATE "roles" SET "is_system" = true, "description" = $2 WHERE "name" = $1`,
                [role.name, role.description],
            );
        }

        // Who holds what.
        const give = (fromRole: string, toRoles: string[]) =>
            queryRunner.query(
                `INSERT INTO "user_roles" ("user_id", "role_id")
                 SELECT u."id", target."id" FROM "user" u
                 JOIN "roles" held ON held."id" = u."role_id" AND held."name" = $1
                 JOIN "roles" target ON target."name" = ANY($2)
                 ON CONFLICT ("user_id", "role_id") DO NOTHING`,
                [fromRole, toRoles],
            );
        await give('ADMIN', ['ARTIST', 'REVIEWER', 'VERIFIER', 'OPERATIONS', 'USER_ADMIN']);
        await give('REVIEWER', ['REVIEWER', 'VERIFIER']);
        await queryRunner.query(
            `INSERT INTO "user_roles" ("user_id", "role_id")
             SELECT u."id", u."role_id" FROM "user" u
             JOIN "roles" held ON held."id" = u."role_id" AND held."name" NOT IN ('ADMIN', 'REVIEWER')
             ON CONFLICT ("user_id", "role_id") DO NOTHING`,
        );

        // Custom roles keep what they could do.
        for (const [before, after] of carriedOver) {
            await queryRunner.query(
                `INSERT INTO "role_permissions" ("role_id", "permission_id")
                 SELECT DISTINCT rp."role_id", newer."id"
                 FROM "role_permissions" rp
                 JOIN "permissions" older ON older."id" = rp."permission_id" AND older."name" = $1
                 JOIN "roles" r ON r."id" = rp."role_id" AND r."is_system" = false AND r."name" <> 'ADMIN'
                 JOIN "permissions" newer ON newer."name" = $2
                 ON CONFLICT ("role_id", "permission_id") DO NOTHING`,
                [before, after],
            );
        }

        // The old permissions go, and so does everything the old ADMIN role held.
        await queryRunner.query(
            `DELETE FROM "role_permissions" WHERE "permission_id" IN (SELECT "id" FROM "permissions" WHERE "name" = ANY($1))`,
            [retired],
        );
        await queryRunner.query(`DELETE FROM "permissions" WHERE "name" = ANY($1)`, [retired]);
        await queryRunner.query(
            `DELETE FROM "role_permissions" WHERE "role_id" IN (SELECT "id" FROM "roles" WHERE "name" = 'ADMIN' AND "is_system" = false)`,
        );

        // System roles hold exactly what is written above.
        await queryRunner.query(
            `DELETE FROM "role_permissions" WHERE "role_id" IN (SELECT "id" FROM "roles" WHERE "name" = ANY($1))`,
            [systemNames],
        );
        for (const role of systemRoles) {
            await queryRunner.query(
                `INSERT INTO "role_permissions" ("role_id", "permission_id")
                 SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
                 WHERE r."name" = $1 AND ($2::boolean OR p."name" = ANY($3))
                 ON CONFLICT ("role_id", "permission_id") DO NOTHING`,
                [role.name, role.permissions === 'ALL', role.permissions === 'ALL' ? [] : role.permissions],
            );
        }

        await queryRunner.query(`ALTER TABLE "user" DROP CONSTRAINT "FK_fb2e442d14add3cefbdf33c4561"`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "role_id"`);
        await queryRunner.query(`DELETE FROM "roles" WHERE "name" = 'ADMIN' AND "is_system" = false`);
    }

    /**
     * Restores the one-role column, giving each user the role of theirs that
     * grants the most. The split roles, the new permissions and the deleted
     * ADMIN role are not put back: restore those from a backup if needed.
     */
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" ADD "role_id" uuid`);
        await queryRunner.query(`ALTER TABLE "user" ADD CONSTRAINT "FK_fb2e442d14add3cefbdf33c4561" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(
            `UPDATE "user" u SET "role_id" = (
               SELECT ur."role_id" FROM "user_roles" ur
               WHERE ur."user_id" = u."id"
               ORDER BY (SELECT COUNT(*) FROM "role_permissions" rp WHERE rp."role_id" = ur."role_id") DESC
               LIMIT 1
             )`,
        );
        await queryRunner.query(
            `UPDATE "roles" SET "name" = 'GENERAL_USER'
             WHERE "name" = 'ARTIST' AND NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'GENERAL_USER')`,
        );
        await queryRunner.query(`ALTER TABLE "user_roles" DROP CONSTRAINT "FK_9e5850a29fcce99b277859f3dba"`);
        await queryRunner.query(`ALTER TABLE "user_roles" DROP CONSTRAINT "FK_b23c65e50a758245a33ee35fda1"`);
        await queryRunner.query(`ALTER TABLE "user_roles" DROP CONSTRAINT "FK_87b8888186ca9769c960e926870"`);
        await queryRunner.query(`ALTER TABLE "user_invitations" DROP COLUMN "role_ids"`);
        await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "is_system"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b23c65e50a758245a33ee35fda"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_87b8888186ca9769c960e92687"`);
        await queryRunner.query(`DROP TABLE "user_roles"`);
    }

}
