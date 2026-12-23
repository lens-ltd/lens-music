import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * WIZ-38. The progress markers of the wizard that was replaced; nothing reads
 * them any more. `down` brings the tables back empty.
 */
export class DropReleaseNavigation1798045000000 implements MigrationInterface {
  name = 'DropReleaseNavigation1798045000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "release_navigation_flows"`);
    await queryRunner.query(`DROP TABLE "static_release_navigation"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "static_release_navigation" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "step_name" character varying NOT NULL, "step_description" character varying, "step_order" integer NOT NULL, "tab_name" character varying NOT NULL, "tab_description" character varying, "tab_order" integer NOT NULL, CONSTRAINT "PK_3041ca24d821ad87608d6145114" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "release_navigation_flows" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by_id" uuid, "last_updated_by_id" uuid, "release_id" uuid NOT NULL, "static_release_navigation_id" uuid NOT NULL, "active" boolean NOT NULL DEFAULT true, "completed" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_ff1b74c5f31a80893e026837d74" UNIQUE ("release_id", "static_release_navigation_id"), CONSTRAINT "PK_0fd43a08ba23422a8dc81aff9ee" PRIMARY KEY ("id"))`);
    await queryRunner.query(`ALTER TABLE "static_release_navigation" ADD CONSTRAINT "FK_6a86ff07fb4dfd7e72020d0fea0" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "static_release_navigation" ADD CONSTRAINT "FK_f9e4debdfb6ea770854062e3b5f" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "release_navigation_flows" ADD CONSTRAINT "FK_61fd7de4929b4a5a016d6207dd3" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "release_navigation_flows" ADD CONSTRAINT "FK_6cb7f5275975898e90bad382771" FOREIGN KEY ("last_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "release_navigation_flows" ADD CONSTRAINT "FK_291b0ff9604d75b6a750de44f13" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    await queryRunner.query(`ALTER TABLE "release_navigation_flows" ADD CONSTRAINT "FK_2d73448cff7b8f8f51594bba98c" FOREIGN KEY ("static_release_navigation_id") REFERENCES "static_release_navigation"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
  }
}
