import { MigrationInterface, QueryRunner } from 'typeorm';

/** MONEY-5. Who shares a track's earnings, and that they agreed. */
export class Splits1798038000000 implements MigrationInterface {
  name = 'Splits1798038000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "split_sheets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "track_id" uuid NOT NULL,
        "effective_from" date NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'WAITING',
        "created_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_sheets" PRIMARY KEY ("id"),
        CONSTRAINT "FK_split_sheets_track" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_split_sheets_track" ON "split_sheets" ("track_id", "effective_from")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_split_sheets_waiting" ON "split_sheets" ("track_id") WHERE "status" = 'WAITING'`);
    await queryRunner.query(`
      CREATE TABLE "split_shares" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "sheet_id" uuid NOT NULL,
        "email" character varying(255),
        "basis_points" integer NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'WAITING',
        "user_id" uuid,
        "workspace_id" uuid,
        "answered_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_split_shares" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_split_shares_basis_points" CHECK ("basis_points" BETWEEN 0 AND 10000),
        CONSTRAINT "FK_split_shares_sheet" FOREIGN KEY ("sheet_id") REFERENCES "split_sheets"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_shares_user" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_split_shares_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_split_shares_sheet_email" ON "split_shares" ("sheet_id", "email")`);
    await queryRunner.query(`CREATE INDEX "IDX_split_shares_email" ON "split_shares" ("email")`);
    await queryRunner.query(`CREATE INDEX "IDX_split_shares_user" ON "split_shares" ("user_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "split_shares"`);
    await queryRunner.query(`DROP TABLE "split_sheets"`);
  }
}
