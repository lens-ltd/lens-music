import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * FIX-11. Releases imported as DELIVERED before Lens kept delivery records get
 * what every delivered release has: a row per store and a delivery. They were
 * delivered outside Lens, so the delivery belongs to an inactive "import"
 * partner, never to a partner Lens delivers through.
 *
 * Which stores the previous distributor sent them to is not recorded. Every
 * active store is assumed, and the delivery's event says so.
 */
export class BackfillImportedDeliveries1797975300000 implements MigrationInterface {
  name = 'BackfillImportedDeliveries1797975300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const imported: Array<{ id: string }> = await queryRunner.query(`
      SELECT r."id" FROM "releases" r
      WHERE r."status" = 'DELIVERED'
        AND r."delivered_date" IS NOT NULL
        AND r."deleted_at" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "deliveries" d WHERE d."release_id" = r."id")
        AND NOT EXISTS (SELECT 1 FROM "release_stores" rs WHERE rs."release_id" = r."id")
    `);
    if (imported.length === 0) return;

    await queryRunner.query(`
      INSERT INTO "delivery_partners" ("slug", "name", "kind", "is_sandbox", "is_active")
      VALUES ('import', 'Imported (delivered outside Lens)', 'MANUAL', false, false)
      ON CONFLICT ("slug") DO NOTHING
    `);

    for (const { id } of imported) {
      const [delivery]: Array<{ id: string }> = await queryRunner.query(
        `
        INSERT INTO "deliveries"
          ("release_id", "partner_id", "type", "status", "attempt", "idempotency_key", "store_ids",
           "queued_at", "sent_at", "acknowledged_at", "created_by_id")
        SELECT r."id", p."id", 'INSERT', 'ACKNOWLEDGED', 1,
               md5(r."id"::text) || md5('import'),
               COALESCE((SELECT array_agg(s."id" ORDER BY s."sort_order") FROM "stores" s WHERE s."is_active"), '{}'),
               r."delivered_date"::timestamptz, r."delivered_date"::timestamptz, r."delivered_date"::timestamptz,
               r."created_by_id"
        FROM "releases" r CROSS JOIN "delivery_partners" p
        WHERE r."id" = $1 AND p."slug" = 'import'
        RETURNING "id"
        `,
        [id],
      );
      await queryRunner.query(
        `
        INSERT INTO "release_stores" ("release_id", "store_id", "delivery_status", "delivery_id", "created_by_id")
        SELECT r."id", s."id", 'DELIVERED', $2, r."created_by_id"
        FROM "releases" r CROSS JOIN "stores" s
        WHERE r."id" = $1 AND s."is_active"
        ON CONFLICT ("release_id", "store_id") DO NOTHING
        `,
        [id, delivery.id],
      );
      await queryRunner.query(
        `
        INSERT INTO "delivery_events" ("delivery_id", "source", "kind", "message", "occurred_at")
        SELECT d."id", 'IMPORT', 'IMPORTED',
               'Delivered outside Lens before delivery records were kept. The stores are assumed: every active store.',
               d."sent_at"
        FROM "deliveries" d WHERE d."id" = $1
        `,
        [delivery.id],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The store rows go with their delivery; the releases themselves are untouched.
    await queryRunner.query(`
      DELETE FROM "release_stores" rs USING "deliveries" d, "delivery_partners" p
      WHERE rs."delivery_id" = d."id" AND d."partner_id" = p."id" AND p."slug" = 'import'
    `);
    await queryRunner.query(`
      DELETE FROM "deliveries" d USING "delivery_partners" p
      WHERE d."partner_id" = p."id" AND p."slug" = 'import'
    `);
    await queryRunner.query(`DELETE FROM "delivery_partners" WHERE "slug" = 'import'`);
  }
}
