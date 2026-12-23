import { MigrationInterface, QueryRunner } from 'typeorm';

/** SEC-24. What was tried, refused or handed out, and when staff were last told. */
export class SecurityEvents1798031000000 implements MigrationInterface {
  name = 'SecurityEvents1798031000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "security_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(),
         "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "kind" character varying(30) NOT NULL,
         "actor_id" uuid, "subject_id" uuid, "email_hash" character varying(64), "ip" character varying(64), "details" jsonb,
         CONSTRAINT "PK_security_events" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_security_events_created_at" ON "security_events" ("created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_security_events_kind_created_at" ON "security_events" ("kind", "created_at")`);
    await queryRunner.query(
      `CREATE TABLE "security_alerts" ("rule" character varying(40) NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL,
         CONSTRAINT "PK_security_alerts" PRIMARY KEY ("rule"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "security_alerts"`);
    await queryRunner.query(`DROP TABLE "security_events"`);
  }
}
