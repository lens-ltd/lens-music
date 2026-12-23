import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Workspaces own the catalogue (RBAC-9, ACCT-1). Every user gets a workspace of
 * their own holding what they created. Records whose creator is gone go to one
 * workspace with no members, which only staff can reach.
 */
export class Workspaces1798015838151 implements MigrationInterface {
    name = 'Workspaces1798015838151'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."workspace_members_role_enum" AS ENUM('OWNER', 'EDITOR', 'VIEWER')`);
        await queryRunner.query(`CREATE TABLE "workspace_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "workspace_id" uuid NOT NULL, "user_id" uuid NOT NULL, "role" "public"."workspace_members_role_enum" NOT NULL DEFAULT 'VIEWER', "invited_by_id" uuid, CONSTRAINT "PK_22ab43ac5865cd62769121d2bc4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4e83431119fa585fc7aa8b817d" ON "workspace_members" ("user_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4896b609c71ca5ad20ad662077" ON "workspace_members" ("workspace_id", "user_id") `);
        await queryRunner.query(`CREATE TYPE "public"."workspaces_type_enum" AS ENUM('ARTIST', 'LABEL')`);
        await queryRunner.query(`CREATE TABLE "workspaces" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "name" character varying(255) NOT NULL, "type" "public"."workspaces_type_enum" NOT NULL DEFAULT 'ARTIST', "personal_user_id" uuid, "default_label_id" uuid, CONSTRAINT "PK_098656ae401f3e1a4586f47fd8e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_0fb816d94567f4efce856484e7" ON "workspaces" ("personal_user_id") `);
        await queryRunner.query(`CREATE TYPE "public"."workspace_invitations_role_enum" AS ENUM('OWNER', 'EDITOR', 'VIEWER')`);
        await queryRunner.query(`CREATE TABLE "workspace_invitations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "workspace_id" uuid NOT NULL, "email" character varying(255) NOT NULL, "role" "public"."workspace_invitations_role_enum" NOT NULL DEFAULT 'VIEWER', "invited_by_id" uuid, CONSTRAINT "PK_525b9069dc828a8ee8fdc62c32c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_1ac6b6f3385aaa08effc8bc206" ON "workspace_invitations" ("email") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c898aa1bea8f225cf28549f1c3" ON "workspace_invitations" ("workspace_id", "email") `);
        await queryRunner.query(`ALTER TABLE "labels" ADD "workspace_id" uuid`);
        await queryRunner.query(`ALTER TABLE "releases" ADD "workspace_id" uuid`);
        await queryRunner.query(`ALTER TABLE "contributors" ADD "workspace_id" uuid`);
        await queryRunner.query(`CREATE INDEX "IDX_abde089be1cb8f9ebc85211e8b" ON "labels" ("workspace_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_aab06425dd510f3d3c87851967" ON "releases" ("workspace_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_3aaca96730bd9d00275f75edc1" ON "contributors" ("workspace_id") `);
        await queryRunner.query(`ALTER TABLE "labels" ADD CONSTRAINT "FK_abde089be1cb8f9ebc85211e8b7" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_f50337f0e921bdd533e02870ec2" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_d95d9ba8093522872a3c8460299" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_4a7c584ddfe855379598b5e20fd" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_4e83431119fa585fc7aa8b817db" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspace_members" ADD CONSTRAINT "FK_d8253dcadc728386999aa6126a7" FOREIGN KEY ("invited_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD CONSTRAINT "FK_122a2fe1ea7e663d6717692274e" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD CONSTRAINT "FK_af821219072b9d07c39f735417c" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD CONSTRAINT "FK_0fb816d94567f4efce856484e76" FOREIGN KEY ("personal_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspaces" ADD CONSTRAINT "FK_5c16a1f54eda1ecd6b3c7ff6c8c" FOREIGN KEY ("default_label_id") REFERENCES "labels"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "releases" ADD CONSTRAINT "FK_aab06425dd510f3d3c878519678" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "contributors" ADD CONSTRAINT "FK_3aaca96730bd9d00275f75edc12" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" ADD CONSTRAINT "FK_458b78406538bf516d0d76d5827" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" ADD CONSTRAINT "FK_0ae64a1187df9f2fa8a1d0c4215" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" ADD CONSTRAINT "FK_cf5df369b7a86ea3cdf18c7b56d" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" ADD CONSTRAINT "FK_df43d23188e48d0920ce4c2895d" FOREIGN KEY ("invited_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);

        await queryRunner.query(`INSERT INTO "workspaces" ("name", "type", "personal_user_id", "created_by_id")
            SELECT "name", 'ARTIST', "id", "id" FROM "user"`);
        await queryRunner.query(`INSERT INTO "workspace_members" ("workspace_id", "user_id", "role")
            SELECT "id", "personal_user_id", 'OWNER' FROM "workspaces" WHERE "personal_user_id" IS NOT NULL`);
        for (const table of ["releases", "contributors", "labels"]) {
            await queryRunner.query(`UPDATE "${table}" t SET "workspace_id" = w."id"
                FROM "workspaces" w WHERE w."personal_user_id" = t."created_by_id"`);
        }
        const [{ orphans }]: [{ orphans: boolean }] = await queryRunner.query(`SELECT
            EXISTS (SELECT 1 FROM "releases" WHERE "workspace_id" IS NULL)
            OR EXISTS (SELECT 1 FROM "contributors" WHERE "workspace_id" IS NULL)
            OR EXISTS (SELECT 1 FROM "labels" WHERE "workspace_id" IS NULL) AS "orphans"`);
        if (orphans) {
            const [home]: Array<{ id: string }> = await queryRunner.query(
                `INSERT INTO "workspaces" ("name", "type") VALUES ('No owner', 'LABEL') RETURNING "id"`);
            for (const table of ["releases", "contributors", "labels"]) {
                await queryRunner.query(`UPDATE "${table}" SET "workspace_id" = $1 WHERE "workspace_id" IS NULL`, [home.id]);
            }
        }
        for (const table of ["releases", "contributors", "labels"]) {
            await queryRunner.query(`ALTER TABLE "${table}" ALTER COLUMN "workspace_id" SET NOT NULL`);
        }
        // A creator was also made a manager of the contributor. Their workspace
        // covers that now, and the row would outlive their leaving a team.
        await queryRunner.query(`DELETE FROM "contributor_managers" m USING "contributors" c
            WHERE c."id" = m."contributor_id" AND m."user_id" = c."created_by_id" AND m."created_by_id" = m."user_id"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`INSERT INTO "contributor_managers" ("contributor_id", "user_id", "created_by_id")
            SELECT c."id", c."created_by_id", c."created_by_id" FROM "contributors" c
            WHERE c."created_by_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "contributor_managers" m
                WHERE m."contributor_id" = c."id" AND m."user_id" = c."created_by_id")`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" DROP CONSTRAINT "FK_df43d23188e48d0920ce4c2895d"`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" DROP CONSTRAINT "FK_cf5df369b7a86ea3cdf18c7b56d"`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" DROP CONSTRAINT "FK_0ae64a1187df9f2fa8a1d0c4215"`);
        await queryRunner.query(`ALTER TABLE "workspace_invitations" DROP CONSTRAINT "FK_458b78406538bf516d0d76d5827"`);
        await queryRunner.query(`ALTER TABLE "contributors" DROP CONSTRAINT "FK_3aaca96730bd9d00275f75edc12"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP CONSTRAINT "FK_aab06425dd510f3d3c878519678"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP CONSTRAINT "FK_5c16a1f54eda1ecd6b3c7ff6c8c"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP CONSTRAINT "FK_0fb816d94567f4efce856484e76"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP CONSTRAINT "FK_af821219072b9d07c39f735417c"`);
        await queryRunner.query(`ALTER TABLE "workspaces" DROP CONSTRAINT "FK_122a2fe1ea7e663d6717692274e"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_d8253dcadc728386999aa6126a7"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_4e83431119fa585fc7aa8b817db"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_4a7c584ddfe855379598b5e20fd"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_d95d9ba8093522872a3c8460299"`);
        await queryRunner.query(`ALTER TABLE "workspace_members" DROP CONSTRAINT "FK_f50337f0e921bdd533e02870ec2"`);
        await queryRunner.query(`ALTER TABLE "labels" DROP CONSTRAINT "FK_abde089be1cb8f9ebc85211e8b7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3aaca96730bd9d00275f75edc1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_aab06425dd510f3d3c87851967"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_abde089be1cb8f9ebc85211e8b"`);
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "workspace_id"`);
        await queryRunner.query(`ALTER TABLE "releases" DROP COLUMN "workspace_id"`);
        await queryRunner.query(`ALTER TABLE "labels" DROP COLUMN "workspace_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c898aa1bea8f225cf28549f1c3"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1ac6b6f3385aaa08effc8bc206"`);
        await queryRunner.query(`DROP TABLE "workspace_invitations"`);
        await queryRunner.query(`DROP TYPE "public"."workspace_invitations_role_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0fb816d94567f4efce856484e7"`);
        await queryRunner.query(`DROP TABLE "workspaces"`);
        await queryRunner.query(`DROP TYPE "public"."workspaces_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4896b609c71ca5ad20ad662077"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4e83431119fa585fc7aa8b817d"`);
        await queryRunner.query(`DROP TABLE "workspace_members"`);
        await queryRunner.query(`DROP TYPE "public"."workspace_members_role_enum"`);
    }

}
