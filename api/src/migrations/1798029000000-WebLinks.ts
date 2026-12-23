import { MigrationInterface, QueryRunner } from 'typeorm';

const IS_WEB = `~* '^https?://[^[:space:]]+$'`;
/** Typed without its beginning, such as `instagram.com/name` or `www.name.com`. */
const IS_BARE = `~* '^(www\\.([a-z0-9-]+\\.)+[a-z]{2,}(/[^[:space:]]*)?|([a-z0-9-]+\\.)+[a-z]{2,}/[^[:space:]]*)$'`;
/** An artist's id or handle, which profile links may hold instead. */
const IS_ID = `~* '^(spotify:artist:)?@?[a-z0-9_.-]{1,100}$'`;

const fixed = (value: string, keepIds = false) =>
  `CASE WHEN ${value} ${IS_WEB} THEN ${value} WHEN ${value} ${IS_BARE} THEN 'https://' || ${value}
   ${keepIds ? `WHEN ${value} ${IS_ID} THEN ${value}` : ''} END`;

/**
 * SEC-4. Stored links become http or https addresses. One typed without
 * `https://` gets it, artist ids stay, and anything else is removed.
 */
export class WebLinks1798029000000 implements MigrationInterface {
  name = 'WebLinks1798029000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "contributors" c SET "profile_links" = COALESCE((
         SELECT jsonb_agg(jsonb_set(link, '{url}', to_jsonb(${fixed(`trim(link->>'url')`, true)})) ORDER BY n)
         FROM jsonb_array_elements(c."profile_links") WITH ORDINALITY AS links(link, n)
         WHERE ${fixed(`trim(link->>'url')`, true)} IS NOT NULL), '[]'::jsonb)
       WHERE jsonb_typeof(c."profile_links") = 'array' AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(c."profile_links") AS link WHERE link->>'url' IS NULL OR NOT (link->>'url' ${IS_WEB}))`,
    );
    await queryRunner.query(
      `UPDATE "contributor_verification_requests" r SET "links" = COALESCE((
         SELECT jsonb_agg(to_jsonb(${fixed('trim(link)')}) ORDER BY n)
         FROM jsonb_array_elements_text(r."links") WITH ORDINALITY AS links(link, n)
         WHERE ${fixed('trim(link)')} IS NOT NULL), '[]'::jsonb)
       WHERE jsonb_typeof(r."links") = 'array' AND EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(r."links") AS link WHERE NOT (link ${IS_WEB}))`,
    );
    await queryRunner.query(
      `UPDATE "release_stores" SET "store_url" = ${fixed(`trim("store_url")`)} WHERE NOT ("store_url" ${IS_WEB})`,
    );
  }

  /** What was removed is not kept, and what was completed still works. */
  public async down(): Promise<void> {}
}
