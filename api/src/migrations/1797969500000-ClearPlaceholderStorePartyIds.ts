import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The store seed used to write `PLACEHOLDER_<SLUG>` into every store's DDEX
 * party id (FIX-4). Those values address nothing; a store without a real id
 * is shown as "Not connected".
 */
export class ClearPlaceholderStorePartyIds1797969500000 implements MigrationInterface {
  name = 'ClearPlaceholderStorePartyIds1797969500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "stores" SET "ddex_party_id" = NULL WHERE "ddex_party_id" LIKE 'PLACEHOLDER\\_%'`,
    );
  }

  public async down(): Promise<void> {
    // The placeholders carried no information, so there is nothing to restore.
  }
}
