# Lens Music: delivery, gaps and UI overhaul spec

> Written 21 December 2026. Extends `docs/plan-sept.md`; task IDs there stay valid.

## Summary

Lens Music can take a release from draft to approved, and then nothing happens: no code sends a release to a store, and no code brings a status or a sales report back. This spec closes that gap with one delivery layer and two transports, and it reshapes the wizard and the interface around it.

The recommended path, in order:

1. **Fix what is broken in production now** (section 7, FIX tasks): the release details link is a 404, a release in review can still be edited and deleted, and stores carry placeholder DDEX party IDs.
2. **Build the delivery core with a manual adapter** so an approved release produces a valid, downloadable package and a tracked delivery record before any partner is signed.
3. **Integrate one REST API partner** for reach to the global stores. Lens cannot get direct Spotify or Apple feeds at its current size, so an aggregator’s API is the only realistic route to them.
4. **Make the DDEX ERN 4.3 output valid and add SFTP transport** for partners that ingest DDEX and for direct deals with regional stores (Boomplay, Audiomack, Mdundo), where Lens keeps the whole margin.
5. **Import sales reports** from both routes into one table, which is the input the royalty work (MONEY tasks in `docs/plan-sept.md`) is waiting for.
6. **Ship wizard v2 and the design pass** in parallel, since they touch the client only.

How to use this document as an implementing agent:

- It extends `docs/plan-sept.md`. Task IDs there stay valid; new tasks here use new numbers or new prefixes (FIX, REST, RPT, RBAC, VER). Where a task here replaces one there, the row says so.
- Paths are relative to the repo root (`api/…`, `client/…`). Every claim about current behaviour in section 2 was checked against the code on 21 December 2026 or seen on https://music.lens.rw the same day.
- Partner facts in section 6 come from the partners’ public pages and from third-party comparisons, and are marked where they are second-hand. Confirm terms with the partner before building against them.
- For anything DDEX, the XSD and the DDEX Knowledge Base decide. Element names in section 4 are a map of what to change, not a substitute for validating.
- Definition of done for every task: typecheck and build pass, new logic has tests, a UI task has screenshots at 375px and 1440px and follows section 8.

## Current state

The app is a NestJS API (`api/`, TypeORM, Postgres, Cloudinary, Resend) and a React 18 client (`client/`, Vite, Tailwind 4, RTK Query). Real users are already in it: production holds one user-submitted single in review and three imported releases marked Delivered.

### Seen on the live site (signed in as super admin)

| Where | What happens | Consequence |
| --- | --- | --- |
| Releases row menu, “View details” | Links to `/releases/:id`, which has no route in `client/src/Router.tsx` and renders the 404 page | No read-only view of any release |
| Releases row menu on a release in review | Offers “Resume” and “Delete”; the wizard opens fully editable | A release can change or vanish after it was submitted |
| Release wizard first load | Skeleton for roughly 10 to 15 seconds before the form appears | Looks broken; measure the API cold start and the request chain |
| Wizard, Overview step | 22 fields, plus a Release labels card and a Related releases card, each with its own primary button; three primary buttons in one view | The first step alone is a long form |
| Wizard chrome | A row of four filled tabs, a boxed “Current section” panel, then boxed sections inside the page card | Three levels of boxes before the first field |
| Wizard labels | “Control Line” and “Performance Line” for the © and ℗ lines; “Metadata language”; “GRid” | Artists see DDEX vocabulary |
| Stores page | Every store shows “Placeholder Spotify”-style DDEX party IDs, no protocol, no endpoint | Nothing can be addressed to a store |
| Dashboard as admin | “Create your first release” while the Releases page lists four | `dashboard.service.ts` filters on `createdById` only |
| Account menu | “Settings” links to `/settings`, which has no route | 404 |
| Sign-in form | Showed “Email is required / Password is required” after the fields were filled programmatically | Check the inputs accept password-manager autofill |

### Delivery and DDEX (code)

- `api/src/modules/ddex/` builds one XML per release and store and returns it from `POST /releases/:releaseId/ddex/ern`. Nothing transmits it.
- The message declares ERN 4.3 (`xmlns:ernm="http://ddex.net/xml/ern/43"`) but its body is ERN 3.8 in shape: `SoundRecordingDetailsByTerritory`, `ImageDetailsByTerritory` and `ReleaseDetailsByTerritory` (builders `resource-list.builder.ts:66,163`, `release-list.builder.ts:75,205`), `DealTerms/Usage/UseType` (`deal-list.builder.ts:31`), full `Release` elements for track releases, and an `UpdateIndicator` attribute. It will not validate against the 4.3 XSD, and no validation runs.
- `ddex-ern-generator.service.ts:138` stamps `ddexMessageSentAt` when the XML is generated, so the database records a send that never happened. Line 283 falls back to the sender DPID `'UNKNOWN'`.
- `resource-list.builder.ts` writes the Cloudinary storage path as `FilePath`, hardcodes `ImageCodecType` to JPEG and the image file name to `cover.jpg`.
- `api/src/seeds/store.seeds.ts:13` writes `PLACEHOLDER_<SLUG>` into every store’s `ddexPartyId` on each seed run, overwriting real values.
- `Store` has `deliveryProtocol` and `deliveryEndpoint` columns and `ReleaseStore` has acknowledgement columns; nothing reads or writes them.
- `ReleaseStatus` has no delivering or takedown-requested state, and nothing ever sets DELIVERED, LIVE or TAKENDOWN except `api/src/scripts/import-purpletape-releases.js`, which inserts the three imported releases as DELIVERED with a new uncommitted `delivered_date` column.
- No queue, no object storage of masters outside Cloudinary, no webhook endpoint, no report import.

### Identifiers and media (code)

- `releases.service.ts:75` sets `upc` at creation to `generateCatalogNumber()`, which returns `LNS<year><6 random digits>`. That is not a UPC. `isValidUpc()` exists in `helpers/releases.helper.ts` and is unused. There is no ISRC allocation; ERN generation rejects tracks without one.
- `music-metadata` is a client dependency only. Direct uploads register whatever technical details the browser reports.

### Lifecycle, roles and verification (code)

- `submitRelease` and `validateRelease` accept a release in any status. `assertCanWriteRelease` (`catalog-access.service.ts:56`) checks ownership, not status. `deleteRelease` hard-deletes in any status.
- Permissions are baked into a JWT that lives one week (`auth.service.ts:49`), and `PermissionsGuard` trusts the token. A role change takes up to a week to apply.
- `PATCH /users/:id/role` needs only `UPDATE_USER` and can assign SUPER\_ADMIN, including to oneself.
- The roles API has create and read only (`roles.controller.ts`). The client calls `PATCH /roles/:id` and `DELETE /roles/:id` (`apiMutationSlice.ts:138,146`) and has an edit page, so role editing fails. `createRole` accepts `createdById` from the request body.
- There are no permissions for labels, deals, delivery, takedowns, reports or payouts; deals reuse `UPDATE_RELEASE`. Seeded roles are SUPER\_ADMIN, ADMIN, REVIEWER and GENERAL\_USER.
- Contributor verification is a status flip (`contributors.service.ts:362-460`): request, verify, reject. No evidence is collected, no history is kept, a rejection sets `verifiedById` and `verifiedAt` on an unverified contributor, and release validation never looks at verification.
- Users have no email verification and no identity check. Approval does not block self-approval.
- `synchronize: true` is still on in `app.module.ts:44` and `data-source.ts:13`.

### What already works and should be kept

Server-side release validation with about 40 rules, the review queue with approve and reject emails, the wizard safety work from M1a PRs 1 and 2 (`useWizardStepNavigation`, `useReleaseOverviewForm`, `useReleaseSelection`, `WizardQueryError`), the token set in `client/src/index.css`, and the shared `SectionCard`, `Table`, `Combobox` and `PhoneField` components.

## Delivery architecture

One delivery module owns the path from “approved” to “live”, and each partner is an adapter behind the same interface. DDEX over SFTP and a REST API are two adapters; a manual adapter is the third and ships first.

```
Approved release ──▶ Delivery service ◀── Generated deals
(validated, codes     (a delivery record     (from stores,
 assigned)             per partner)           territory, dates)
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
  Manual adapter       DDEX adapter        REST adapter
  zip for an admin     ERN 4.3 batch       JSON and files
  to upload            over SFTP           to an API
        │                   │                   │
        ▼                   ▼                   ▼
  Partner portal       DDEX recipient      API partner
  uploaded by hand     regional store      aggregator with
                       or aggregator       store deals
        │                   │                   │
        ▼                   ▼                   ▼
  status set by        acknowledgement     webhooks, polling,
  an admin             and DSR files       statements
        └───────────────────┴───────────────────┘
   All three write delivery events, store status and sales lines.
```

Approved release · validated, codes assigned\
Delivery service · a delivery record per partner\
Generated deals · from stores, territory, dates\
Manual adapter · zip for an admin to upload\
DDEX adapter · ERN 4.3 batch over SFTP\
REST adapter · JSON and files to an API\
Partner portal · uploaded by hand\
DDEX recipient · regional store or aggregator\
API partner · aggregator with store deals\
Status and sales reports come back · status set by an admin · acknowledgement and DSR files · webhooks, polling, statements · All three write delivery events, store status and sales lines.

An approved release becomes one delivery record per partner; the adapter decides how it travels, and every answer returns to the same tables.

### Principles

- **A store is reached through a route.** A release is delivered to partners, not to stores. Each store maps to the partner that carries it, so “Spotify” can move from an aggregator’s API to a direct feed by changing one row.
- **Every send is a record.** A `Delivery` row exists before any byte leaves, carries an idempotency key, and is the only thing that moves `ReleaseStore.deliveryStatus`.
- **Status comes back by three doors** (acknowledgement files, webhooks, polling) and all three write the same append-only event table.
- **Nothing partner-specific leaks into the release model.** Partner IDs, store codes and credentials live in the delivery tables and in secrets.
- **Delivery runs in jobs**, never in a request. Approving a release enqueues work and returns.

### New module

`api/src/modules/delivery/` with:

| File | Purpose |
| --- | --- |
| `delivery.module.ts` | Wires entities, queue, adapters |
| `delivery.service.ts` | `planDelivery(releaseId)`, `enqueue()`, `retry()`, `requestTakedown()`; owns status transitions |
| `delivery.processor.ts` | Queue worker: build, send, record |
| `delivery-status.service.ts` | Applies inbound status updates to `Delivery`, `ReleaseStore`, `Release` |
| `adapters/delivery-adapter.interface.ts` | The interface below |
| `adapters/manual.adapter.ts` | Builds a zip for an admin to upload by hand |
| `adapters/ddex-sftp.adapter.ts` | Section 4 |
| `adapters/rest/*.adapter.ts` | Section 5, one file per partner |
| `adapters/adapter.registry.ts` | Resolves an adapter from `DeliveryPartner.kind` and `slug` |
| `webhooks.controller.ts` | `POST /api/webhooks/delivery/:partnerSlug` |
| `delivery.controller.ts` | Admin endpoints: list, detail, retry, download package, takedown |

```ts
export interface DeliveryAdapter {
  readonly kind: 'MANUAL' | 'DDEX_SFTP' | 'REST';
  /** Partner-specific checks beyond release validation. Empty array means deliverable. */
  validate(ctx: DeliveryContext): Promise<DeliveryIssue[]>;
  deliver(ctx: DeliveryContext): Promise<DeliveryReceipt>;   // first delivery
  update(ctx: DeliveryContext): Promise<DeliveryReceipt>;    // metadata or asset change
  takedown(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  /** Pull-based status for partners without push. */
  pollStatus(delivery: Delivery): Promise<StatusUpdate[]>;
  /** Push-based status: a webhook body or an acknowledgement file. */
  parseInbound?(input: InboundPayload): Promise<StatusUpdate[]>;
  /** Sales or statement files for a period. */
  fetchReports?(period: ReportPeriod): Promise<ReportFile[]>;
}

export interface DeliveryContext {
  release: Release;            // with tracks, audio files, contributors, labels, genres
  partner: DeliveryPartner;
  stores: StoreRoute[];        // the stores this delivery covers
  territories: TerritoryScope; // { mode: 'WORLDWIDE' | 'INCLUDE' | 'EXCLUDE'; codes: string[] }
  deals: GeneratedDeal[];      // from DealsGenerator, never hand-entered by artists
  assets: AssetLocator;        // signed read URLs or streams for masters and artwork
  delivery: Delivery;
}

export interface StatusUpdate {
  deliveryId?: string;
  partnerReleaseId?: string;
  storeSlug?: string;          // absent when the update covers the whole delivery
  status: 'ACCEPTED' | 'REJECTED' | 'PROCESSING' | 'LIVE' | 'TAKEN_DOWN' | 'FAILED';
  storeUrl?: string;
  message?: string;
  occurredAt: Date;
  raw: unknown;
}
```

### Data model

New entities in `api/src/entities/`, each with a migration (this work depends on OPS-1, migrations replacing `synchronize`).

| Entity | Columns | Notes |
| --- | --- | --- |
| `DeliveryPartner` | `slug` unique, `name`, `kind` (MANUAL, DDEX\_SFTP, REST), `ernVersion` nullable, `recipientDpid` nullable, `config` jsonb, `secretRef`, `isSandbox`, `isActive` | `config` holds non-secret settings (host, base URL, batch profile, hash algorithm). `secretRef` names an env var or secret-manager key; no credential is stored in the table |
| `StoreRoute` | `storeId`, `partnerId`, `partnerStoreCode`, `priority`, `isActive`; unique on store and partner | The highest-priority active route wins. Replaces `Store.deliveryProtocol`, `deliveryEndpoint` and `ddexPartyId`, which are dropped after backfill |
| `Delivery` | `releaseId`, `partnerId`, `type` (INSERT, UPDATE, TAKEDOWN), `status`, `attempt`, `idempotencyKey` unique, `messageId`, `batchId`, `partnerReleaseId`, `packageKey`, `error` jsonb, `queuedAt`, `sentAt`, `acknowledgedAt`, `requestedById` | `idempotencyKey` = sha256 of release id, partner id, type and a content hash of metadata plus asset checksums, so an unchanged resend is a no-op |
| `DeliveryEvent` | `deliveryId`, `storeId` nullable, `source` (ACK\_FILE, WEBHOOK, POLL, SYSTEM, ADMIN), `kind`, `payload` jsonb, `occurredAt` | Append-only. The delivery timeline in the UI reads this |
| `PartnerEntityMap` | `partnerId`, `entityType` (LABEL, ARTIST, RELEASE, TRACK), `entityId`, `partnerEntityId` | REST partners create their own IDs; store them once |

Changes to existing entities:

- `ReleaseStore`: add `deliveryId`, `storeUrl`, `liveAt`, `takenDownAt`. Extend `ReleaseDeliveryStatus` to PENDING, QUEUED, IN\_PROGRESS, DELIVERED, LIVE, FAILED, TAKEDOWN\_REQUESTED, TAKEN\_DOWN. Keep the `ddex*` columns for the DDEX adapter and stop writing `ddexMessageSentAt` at generation.
- `Release`: add DELIVERING and TAKEDOWN\_REQUESTED to `ReleaseStatus`; add `territoryMode`; commit `deliveredDate`. Implement the transition table from LIFE-1 in one `transition()` function.
- `AudioFile` and `Release` cover art: store `checksumMd5` beside `checksumSha256`, computed on the server (many DDEX recipients ask for MD5).

### Status rules

`Delivery.status`: QUEUED → BUILDING → SENDING → SENT → ACKNOWLEDGED, or FAILED from any step, or CANCELLED before SENDING.

| Event | Release | ReleaseStore rows on that delivery |
| --- | --- | --- |
| Approve | APPROVED → DELIVERING once the first delivery is queued | QUEUED |
| Package sent | stays DELIVERING | IN\_PROGRESS |
| Partner accepts | DELIVERED when every delivery is acknowledged | DELIVERED |
| First store reports live | LIVE | LIVE with `storeUrl`, `liveAt` |
| Partner or store rejects | stays DELIVERING; an admin alert is raised | FAILED with the message |
| Takedown approved | TAKEDOWN\_REQUESTED | TAKEDOWN\_REQUESTED |
| Takedown confirmed everywhere | TAKENDOWN | TAKEN\_DOWN |

Failures retry with exponential backoff (1, 5, 30 minutes, then 4 hours, 5 attempts), then stop and wait for an admin. A FAILED delivery never changes a release back to draft.

### Infrastructure this needs

- **Queue** (OPS-7): BullMQ with Redis as already decided. If Redis is not provisioned when this work starts, `pg-boss` on the existing Postgres gives the same retry and scheduling semantics and can be swapped later; keep the queue behind a small `JobQueue` interface either way.
- **Master storage** (SEC-9): delivery needs the original bytes with a server-verified checksum. Move masters and artwork to private object storage (S3-compatible or Azure Blob) with signed reads; keep Cloudinary for previews and thumbnails. Until that lands, the adapter downloads from Cloudinary and re-verifies the checksum before packaging.
- **Deals generator** (replaces the artist-facing deals form, WIZ-18): `api/src/modules/deals/deals-generator.service.ts` produces deals from stores, territory scope, release date, pre-order date and a price tier. Default set: subscription streaming, ad-supported streaming, and permanent download, worldwide, starting on the release date.
- **Scheduled jobs**: poll in-flight deliveries every 30 minutes, scan acknowledgement folders every 15 minutes, pull reports daily.

### Admin and artist surfaces

- Admin: a Delivery page (list of deliveries with partner, type, status, age), a delivery detail with the event timeline, retry, and “Download package”; a Partners page replacing most of today’s Stores page (partners, routes per store, sandbox toggle, last successful delivery).
- Artist: the release page shows one line per store: Queued, Processing, Live with a link, or Needs attention. No partner names, no DDEX terms.

## Pass A: DDEX delivery

The DDEX pass makes Lens able to hand a standards-valid ERN 4.3 package to any recipient that ingests DDEX: a regional store under a direct deal, or an aggregator that accepts DDEX from sub-distributors. It has eight parts, in build order.

Why 4.3 and nothing older: Spotify’s provider documentation says support for ERN versions before 4.3 ended on 1 April 2026 ([source](https://providersupport.spotify.com/article/step-1-getting-startedd)), DDEX advises implementing the most recent ERN 4.3.x ([source](<https://kb.ddex.net/implementing-each-standard/electronic-release-notification-message-suite-(ern)>)), and YouTube’s feed accepts 3.4 to 3.8 and 4.3 ([source](https://support.google.com/youtube/answer/3503737?hl=en)). Build a 3.8.2 generator only if a signed partner requires it.

### A1. Get a DPID

Apply for the free DDEX Implementation Licence at dpid.ddex.net; the DPID is issued with it, usually within seconds ([source](https://kb.ddex.net/reference-material/dpid-registry), [source](https://kb.ddex.net/implementing-each-standard/best-practices-for-all-ddex-standards/guidance-on-identifiers-and-iso-codes-lists/how-many-dpids-do-i-need)). DDEX membership is not required. Put the DPID in `DDEX_SENDER_DPID`, make it required at boot (OPS-2), and delete the `'UNKNOWN'` fallback. DDEX notes an aggregator may need more than one DPID when it runs separate channels; one is enough to start.

### A2. Rewrite the generator to real ERN 4.3 (replaces DDEX-1)

The DDEX page on ERN 3 versus ERN 4 names the two structural changes that the current builders miss: ERN 4 has no `DetailsByTerritory` composite, and track releases use a slim `TrackRelease` composite instead of a full `Release` ([source](<https://kb.ddex.net/implementing-each-standard/electronic-release-notification-message-suite-(ern)/ern-4-explained/differences-between-ern-3-and-ern-4>)). Vendor the 4.3 XSD and the DDEX sample messages first, then change each builder until the samples and the output agree.

| File in `api/src/modules/ddex/` | Change |
| --- | --- |
| `ddex-ern-generator.service.ts` | Take a `DeliveryContext`, not a release id and store id. One message per partner and release, not per store. Remove the `releaseStoreRepo.update` that stamps `ddexMessageSentAt`. Root attributes per the 4.3 XSD (`ReleaseProfileVersionId`, `AvsVersionId`, `LanguageAndScriptCode`); drop `UpdateIndicator`, which the 4.x schema does not carry. Choose the release profile from the profile list for ERN 4.3 |
| `builders/message-header.builder.ts` | `MessageControlType` from `partner.isSandbox` (TestMessage or LiveMessage). Sender name is the Lens legal entity, never the artist. Add `SentOnBehalfOf` only when a partner asks for it |
| `builders/party-list.builder.ts` | One `Party` per artist, contributor, label and rights controller, with `PartyReference`, `PartyName/FullName`, and identifiers where held (ISNI, IPI, and store artist IDs as proprietary IDs) |
| `builders/resource-list.builder.ts` | `SoundRecording` without the territory wrapper: `ResourceReference`, `Type`, a `SoundRecordingEdition` holding the ISRC, ℗ line and `TechnicalDetails`, then `DisplayTitleText`, `DisplayTitle`, `DisplayArtistName`, `DisplayArtist`, `Contributor`, `Duration`, `ParentalWarningType`, `LanguageOfPerformance`. File name, size and hash come from the package builder (A4), not from Cloudinary. `Image`: real codec from the stored file, real file name |
| `builders/release-list.builder.ts` | Main `Release`: `ReleaseReference`, `ReleaseType`, `ReleaseId` (ICPN, catalog number), `DisplayTitleText`, `DisplayTitle`, `DisplayArtistName`, `DisplayArtist`, `ReleaseLabelReference`, `PLine`, `CLine`, `Genre`, `OriginalReleaseDate`, `ParentalWarningType`, `ResourceGroup` (one nested group per disc). Then one `TrackRelease` per track. Territory overrides from `ReleaseTerritoryDetail` become repeated elements with `ApplicableTerritoryCode`, not wrappers |
| `builders/deal-list.builder.ts` | `DealTerms` with `TerritoryCode` or `ExcludedTerritoryCode`, `ValidityPeriod`, `CommercialModelType` and `UseType` directly (no `Usage` wrapper). One `ReleaseDeal` for the album and one for the track releases as the profile requires. Pre-order and preview dates go in `ReleaseVisibility`/`TrackReleaseVisibility`. Deals come from `DealsGenerator`, filtered to the stores on this delivery |
| `helpers/ern-reference-manager.ts` | Keep. Make references deterministic for a given release so golden files are stable |

Treat the element names above as the expected shape and the XSD as the authority. Where they disagree, the XSD wins and this table is wrong.

### A3. Validate every message (replaces DDEX-2)

- Vendor `release-notification.xsd` for 4.3 and the AVS schema it imports under `api/src/modules/ddex/xsd/`.
- `ddex-validator.service.ts` runs XSD validation on every generated message (libxmljs2, or `xmllint` in a child process inside the worker image). A message that fails is never packaged; the delivery goes to FAILED with the validator output in `error`.
- Golden-file tests for a single, a six-track EP, a two-disc album, an explicit track, a featured artist, a territory-excluded release and a takedown. Each test builds the message, validates it, and compares it to the stored file.
- A second layer, `partner-profile.validator.ts`, holds per-recipient rules that the XSD cannot express (required credits, title casing, artwork size, audio format). Start it with the rules the first signed partner publishes.

### A4. Identifiers the message depends on (ID-1, ID-2)

- **UPC/EAN**: stop writing `LNS…` into `upc`. Add a `upc_pool` table (code, status, releaseId, assignedAt). Fill it from a GS1 company prefix or from codes the partner issues. Assign at submit, validate user-supplied codes with `isValidUpc()` plus the check digit.
- **ISRC**: add `isrc_registrant` config (country code and registrant code) and a per-year sequence allocated in a transaction. Obtain the registrant code from the national ISRC agency, or from the International ISRC Registration Authority where no national agency operates; confirm which applies to Rwanda before applying. Accept user-supplied ISRCs after format validation.
- **Catalog number**: keep `LM-<UPC>` or a per-label pattern, separate from the UPC (ID-3).

### A5. Package a batch

`api/src/modules/delivery/packaging/ddex-package.builder.ts` builds the folder the ERN choreography for SFTP and cloud storage describes: a batch folder, one folder per release, the XML, a `resources` folder, and a manifest whose arrival tells the recipient the batch is complete ([source](<https://kb.ddex.net/implementing-each-standard/electronic-release-notification-message-suite-(ern)>), [source](https://support.google.com/youtube/answer/3503737)).

```
<batchId>/                      # e.g. 20261221T184500123
  <UPC>/
    <UPC>.xml                   # the NewReleaseMessage
    resources/
      <UPC>_01_001.flac         # disc_track
      <UPC>_01_002.flac
      <UPC>.jpg
  BatchComplete_<batchId>.xml   # written last
```

- The layout, naming pattern, hash algorithm and manifest form are per-partner settings in `DeliveryPartner.config.batchProfile`; the tree above is the default. Read the choreography version the partner names before fixing them.
- Stream files from storage to the package location and recompute the hash while streaming. A mismatch with the stored checksum fails the delivery.
- Keep the built package (zip) in private storage under `Delivery.packageKey` for 90 days. The manual adapter stops here and offers the zip for download.

### A6. Transport

`adapters/ddex-sftp.adapter.ts` with `ssh2-sftp-client`:

- Key-based auth; host, port, username and base path in `config`, private key through `secretRef`.
- Upload resources, then the XML, then the manifest. Upload to a temporary name and rename if the partner allows it.
- Resume or restart cleanly: the batch id is derived from the delivery id and attempt, so a retry never mixes files with a previous attempt.
- Set `Delivery.sentAt` and `messageId` only after the manifest is confirmed on the server. This is the only place `ddexMessageSentAt` is written.
- Timeouts and a concurrency of one per partner host.

### A7. Acknowledgements, updates and takedowns

- **Acknowledgements**: a scheduled job lists the partner’s acknowledgement folder, downloads new files, and passes each to `parseInbound()`. Map accepted, rejected and per-resource errors to `StatusUpdate`s. Store the raw file in `DeliveryEvent.payload`. Recipients differ in what they return (an acknowledgement XML, a status feed, or a dashboard only), so the parser is per partner behind one method.
- **Updates**: ERN messages are complete statements, so a change resends the whole message with its deals ([source](https://new.ddex.net/wp-content/uploads/2024/04/ernoverview240326.pdf)). Send assets again only when their checksum changed and the partner’s profile supports metadata-only updates.
- **Takedowns**: per the partner’s choreography, either a new message whose deals end (a `ValidityPeriod` end date) or a `PurgeReleaseMessage`. Drive it from `Deal.takedownDate` and `takedownReason`, which already exist.

### A8. Sales reports in

Regional stores report to their content providers with DDEX DSR flat files on a monthly cycle, as described for Boomplay and Audiomack by a distributor that delivers to both ([source](https://interspacemusic.com/blog/?p=5274), [source](https://interspacemusic.com/blog/?p=5275)); confirm the profile and cadence in each contract.

- `api/src/modules/reports/` with `ReportFile` (partner, period, file hash unique, row counts, status) and `SalesLine` (report file, ISRC, UPC, store, territory, period, use type, units, gross amount in minor units, currency, raw row number).
- `dsr-flat-file.parser.ts` reads the tab-separated DSR profiles the partner sends. Rows that match no track or release go to an unmatched queue for an admin.
- Imports are idempotent on file hash and run as jobs. This is MONEY-2; the REST pass writes the same `SalesLine` table from statement endpoints.

### Onboarding a DDEX recipient (checklist for each new partner)

1. Exchange DPIDs; record the recipient’s in `DeliveryPartner.recipientDpid`.
2. Get their ERN version, release profile, choreography version, file naming and hash rules, and their content style guide.
3. Create the partner row with `isSandbox = true`; send test batches (`MessageControlType` TestMessage) for a single, an album, an update and a takedown.
4. Fix what their ingestion team reports; add each rule to `partner-profile.validator.ts`.
5. Agree the acknowledgement and reporting channels; implement `parseInbound` and the report parser.
6. Switch to live with one real release and watch it to a store URL before opening the route.

## Pass B: REST API delivery

The REST pass sends a release to an aggregator as JSON and files, and the aggregator generates DDEX for each store under its own deals. It reaches Spotify, Apple Music, YouTube Music and the rest in one integration, at the cost of the partner’s fee.

The design below is partner-neutral. Where it shows concrete endpoints it uses LabelGrid’s, because that API is documented in public and has a sandbox on every API plan ([source](https://labelgrid.com/solutions/white-label-and-api/)); the same adapter shape fits Limbo Music’s `/v2/distributions` and `/v2/royalties` ([source](https://limbo-www.pages.dev/api-music-distribution)). Read the chosen partner’s reference before writing calls. Do not guess paths.

### B1. Adapter skeleton

```
api/src/modules/delivery/adapters/rest/
  rest-adapter.base.ts        # http client, auth, retries, rate limiting, error mapping
  <partner>.adapter.ts        # implements DeliveryAdapter
  <partner>.mapper.ts         # Lens model -> partner payloads, pure functions
  <partner>.webhook.ts        # signature check + event -> StatusUpdate
  <partner>.types.ts          # request and response types from the partner's docs
  __fixtures__/               # recorded sandbox responses for contract tests
```

`rest-adapter.base.ts` provides: bearer or OAuth client-credentials auth with token caching, a 30-second timeout, retries on 429 and 5xx with backoff and jitter, an `Idempotency-Key` header where the partner supports one, a per-partner rate limiter, and redaction of tokens in logs.

### B2. Delivery flow

1. **Resolve entities.** For the label and each artist on the release, look up `PartnerEntityMap`; create the missing ones at the partner and store their IDs. Send store artist IDs (Spotify, Apple) when the contributor has them, so the release lands on the right artist page.
2. **Create or update the release** with tracks and credits. Store `partnerReleaseId` on the `Delivery` and in `PartnerEntityMap`.
3. **Upload assets.** Use the partner’s upload mechanism (pre-signed URL, multipart, or pull-from-URL). Prefer giving the partner a short-lived signed URL to the master so files never pass through the API process.
4. **Validate at the partner** (LabelGrid: `POST /releases/{id}/validate`). Map every partner error to `{ step, field, code, message }` using a table in the mapper, and surface it on the delivery and, where the artist can fix it, on the release.
5. **Distribute** to the store codes from `StoreRoute.partnerStoreCode`, with territories and the release date (LabelGrid: `POST /releases/{id}/distribute`). Set `Delivery.sentAt`.
6. **Track status** by webhook, with polling as a fallback.

`update()` repeats steps 2 to 5 for changed fields. `takedown()` calls the partner’s takedown or un-distribute endpoint for the listed stores.

### B3. Field mapping

The mapper is where most of the work is. Build it as a table-driven module with a unit test per row.

| Lens | Partner payload | Rule |
| --- | --- | --- |
| `Release.title`, `titleVersion` | title, version | Strip “feat.” from titles; featured artists travel as credits |
| `Release.type` | release type | MIXTAPE maps to album unless the partner has a mixtape type |
| `upc` | UPC | Send only a real code; omit to let the partner assign, then store what comes back |
| `Track.isrc` | ISRC | Same rule as UPC |
| Release and track contributors | artists and credits | `ContributorRole` to the partner’s role list; one table, reviewed against their docs |
| `cLine`, `pLine` | © and ℗ | Year and owner; default from label or artist |
| Genres | genre, subgenre | A mapping file per partner; unmapped genres block delivery with a clear message |
| `parentalAdvisory` | explicit flag | Per track, with the release value derived |
| `primaryLanguage` | language | ISO 639-1 to whatever the partner uses |
| Territory scope | territories | WORLDWIDE, or include or exclude lists |
| `digitalReleaseDate`, `preorderDate`, `originalReleaseDate` | release, pre-order and original dates | Dates are sent as local dates; the timezone rule comes from the partner |
| `ReleaseStore` rows | DSP list | Through `StoreRoute.partnerStoreCode`; a store with no route on this partner is skipped and reported |
| Lyrics | lyrics | Only if the partner delivers lyrics |

### B4. Webhooks

`POST /api/webhooks/delivery/:partnerSlug`, outside the JWT guard:

- Read the raw body (add a raw-body parser for this route in `main.ts`), verify the partner’s signature (HMAC with the shared secret, constant-time compare), and reject anything older than five minutes.
- Deduplicate on the partner’s event id in `DeliveryEvent`.
- Respond 2xx immediately and enqueue processing.
- `parseInbound()` turns the event into `StatusUpdate`s: validation failed, delivered to store, live with URL, taken down, statement ready.

LabelGrid states webhooks with test hooks and delivery logs are in every API plan; Limbo lists its webhooks as still in development with beta access on request, so a Limbo integration starts with polling ([source](https://labelgrid.com/solutions/white-label-and-api/), [source](https://limbo-www.pages.dev/api-music-distribution)).

### B5. Polling fallback

A job every 30 minutes calls `pollStatus()` for deliveries in SENT or ACKNOWLEDGED with stores not yet LIVE, for at most 21 days, then raises an admin alert. Polling and webhooks feed the same `delivery-status.service.ts`, which ignores updates older than the row’s current state.

### B6. Statements and analytics

- `fetchReports(period)` pulls the partner’s statements (LabelGrid: `GET /statements`; Limbo: `GET /v2/royalties`, also as monthly CSV or XML) and writes `ReportFile` and `SalesLine` rows, the same tables as the DSR import.
- Store the partner’s fee per line where the statement exposes it, so Lens’s 15% is computed on what Lens actually receives.
- Trends endpoints (daily streams by store and territory) feed the dashboard later (GROW-2); do not block delivery on them.

### B7. Configuration and safety

- Env: `<PARTNER>_API_BASE_URL`, `<PARTNER>_API_TOKEN` or client id and secret, `<PARTNER>_WEBHOOK_SECRET`. `DeliveryPartner.isSandbox` picks the sandbox base URL.
- Staging always points at the partner sandbox. A production build refuses to start a live REST delivery when `isSandbox` is true and refuses sandbox when it is false.
- Contract tests replay recorded sandbox responses. One opt-in end-to-end test (`npm run test:partner`) runs a full sandbox delivery.
- A kill switch per partner (`isActive`) stops new deliveries without a deploy.

### B8. What the partner must answer before code starts

1. Who issues UPCs and ISRCs, and can Lens bring its own?
2. Sub-accounts: can each Lens label or artist be a separate entity for statements and takedowns?
3. Asset ingestion: accepted formats, maximum sizes, upload method.
4. Validation rules and their error codes, as a list.
5. Webhook events, signature scheme, retry policy.
6. Statement cadence, currency, format, and whether lines carry store, territory and ISRC.
7. Takedown and metadata-update endpoints and turnaround.
8. Content review: does the partner review each release, and how long does it take?
9. Exit terms: catalogue transfer out, and who owns store relationships and artist data.

## Partners to approach

No partner found offers a documented API, zero upfront cost and a pure royalty share all at once. The closest fits are LabelGrid (lowest published fixed cost plus 5%), ToneGrid (African operator, new and looking for partners) and Limbo Music (custom proposals, reportedly commission-based for distribution partners). Approach those three first and the regional stores in parallel.

The terms below are what each company or a named third party publishes; several rows rest on a competitor’s comparison pages and say so. Nothing here is a recommendation to sign: get terms in writing, and have the contract reviewed.

### API and white-label partners (Pass B, and DDEX intake where offered)

| Partner | What is public | Cost model as published | Fit for Lens | First ask |
| --- | --- | --- | --- | --- |
| [LabelGrid](https://labelgrid.com/solutions/white-label-and-api/) | REST API with public docs, sandbox, webhooks, statements endpoint. States it is a Spotify Preferred Provider and a Merlin member. Lists Boomplay and Anghami among its stores | Starter API $139/month billed yearly ($1,668/year) on a 2-year commitment, 3,000 tracks, 5 label portals. Keeps 5% on its store network; 100% to you on your own direct deals. DDEX import and own-deal feeds carry quoted setup fees | The only option that can be evaluated and built against today without a sales cycle. A fixed fee, not free onboarding | Sandbox access on the Starter plan; whether Lens can bring its own UPCs and ISRCs; sub-accounts per artist |
| [ToneGrid](https://techcabal.com/?p=194463) (InterSpace group, Nigeria) | White-label platform launched 2026 on InterSpace’s delivery stack; 24 partners at launch per TechCabal. A competitor’s comparison lists a documented REST API and pricing from $199/month ([source](https://labelgrid.com/compare/best-music-distribution-apis/)). InterSpace says it delivers ERN 4.3 to Boomplay directly ([source](https://interspacemusic.com/blog/?p=5274)) | Not confirmed first-hand | African operator with African stores and payout experience; a young platform, so terms may be negotiable and maturity is unproven | API-only use without their hosted dashboard; commission-only terms; which stores are direct |
| [Limbo Music](https://limbo-www.pages.dev/api-music-distribution) (Madrid) | REST API (JSON:API, OAuth 2.0), ERN 4.3 and 3.8.2, royalties endpoint. Direct contracts named with TikTok, Amazon, Apple, Qobuz, Beatport and Tidal; Spotify and YouTube through Merlin. Webhooks in beta. Production access needs KYC | Custom proposal only. A competitor’s page reports distribution partners pay a commission on royalties and API partners a platform fee ([source](https://labelgrid.com/compare/best-music-distribution-apis/)); unverified | Could match the royalty-share preference if the commission route includes API access | Commission-only proposal with API; minimum catalogue or revenue; test keys |
| [Revelator](https://revelator.com/pricing/revelator-pro) | Documented API; credentials through a representative. Revelator Pro lists white-label options and third-party API integrations | “Contact sales”; its page says setup and distribution fees apply. Third-party price reports range widely and are unreliable | Mature, but sales-led and likely the most expensive of this group | Entry pricing for an API-only client under 1,000 tracks |
| [SonoSuite](https://sonosuite.com/en/?p=16626) | Hosted white-label platform in three tiers; higher tiers list an “API workaround” and setup of your own deals | Priced per client with a one-time activation fee (per a competitor’s summary, [source](https://labelgrid.com/compare/sonosuite-alternative/)) | Its product is the dashboard Lens already built; weak fit unless the API is complete | Whether the API covers the full release lifecycle |
| [EVEARA](https://eveara.com/features/) | Turnkey white-label distribution for brands; over 80 partners per Digital Music News ([source](https://www.digitalmusicnews.com/2025/07/02/diy-music-distribution-eveara/)). API documentation is not public | Quote-based | Same concern as SonoSuite | API scope and a revenue-share option |
| [Horus Music](https://www.horusmusic.global/music-services/) | White-label platform (“My Client Zone”) set up in as little as 72 hours; a separate Africa artist-and-label service with no upfront cost ([source](https://horusmusic.global/?p=3446)) | Not published for white label | A manual fallback: no API found, so Lens staff would re-key or upload releases | Bulk or DDEX intake; revenue share |

### Regional stores to approach directly (Pass A)

| Store | Why | What is known | First ask |
| --- | --- | --- | --- |
| Boomplay | Largest African streaming service; core audience for a Rwandan catalogue | Takes content from distributors over DDEX ERN, not from individual artists, and reports monthly ([source](https://interspacemusic.com/blog/?p=5274)) | Content-provider agreement, DDEX onboarding guide, DPID, reporting format |
| Audiomack | Strong in African markets and hip-hop | Accepts distributor deliveries over DDEX as well as direct artist uploads ([source](https://interspacemusic.com/blog/?p=5275)) | Distributor feed onboarding and monetisation terms |
| Mdundo | East African reach, Kenya-based | Works with distributors and labels including Africori and Content Connect Africa ([source](https://musicinafrica.net/?p=190383)) | Delivery format and licensing terms |
| YouTube | Dominant listening platform in several African markets | DDEX feed is for label and distributor partners with Content Manager access ([source](https://support.google.com/youtube/answer/3503737?hl=en)) | Partner eligibility; realistic only after catalogue volume grows |

### Not realistic yet

- **Spotify and Apple Music direct.** Both are reached through an aggregator for a distributor of Lens’s size. Revisit when the catalogue and monthly revenue justify the application.
- **Merlin.** Collective licensing for independents, with an admin fee of 1.5% to 3% ([source](https://merlinnetwork.org/trade-associations)). Its membership criteria were not checked for this spec; ask Merlin directly once Lens has a year of statements.
- **Africori.** Now owned by Warner Music Group ([source](https://mdundo.com/news/52023)); a possible distributor for a label catalogue, not an infrastructure partner.

### Order of outreach

1. **The current distributor of the PURPLETAPE catalogue.** The three imported releases already carry real UPCs and are marked Delivered, so someone delivers them today. That relationship may be the cheapest first route; ask them for bulk, API or DDEX intake.
2. **LabelGrid sandbox**, so the REST adapter is built and tested while commercial talks run elsewhere.
3. **ToneGrid and Limbo Music** for commission-based terms.
4. **Boomplay, Audiomack and Mdundo** for direct feeds, once A2 and A3 produce validated sample messages to attach.
5. Revelator, SonoSuite and EVEARA only if the first three API options fail.

### What to put in the first message

- Who Lens is: a Rwanda-based distributor with its own platform, live at music.lens.rw, with review and QC before anything is delivered.
- What exists: catalogue size today, releases in the pipeline, the genres and territories it serves.
- What Lens brings technically: its own front end and metadata validation, ERN 4.3 output (attach a validated sample once A3 is done), and a REST client.
- What Lens asks: API or DDEX intake, sub-accounts or label entities, statements by ISRC and territory, and a royalty-share commercial model with no upfront fee.
- Content controls: identity checks on uploaders, artwork and audio QC, a takedown process, and a stance on artificial streaming.

## Implementation gaps

Beyond delivery, four areas block a trustworthy release: production defects, the release lifecycle, verification, and roles. Each gap below is a task; IDs in brackets point to the matching task in `docs/plan-sept.md`, which this table supersedes where they differ.

### Fix first (production defects)

| ID | Gap | Change | Files |
| --- | --- | --- | --- |
| FIX-1 | “View details” opens a 404 | Add the read-only release page at `/releases/:id` (CAT-5): cover, status line, tracks, credits, per-store delivery status, history. Until it exists, remove the menu item | `client/src/Router.tsx`, `client/src/hooks/releases/columns.releases.tsx`, new `client/src/pages/releases/ReleaseDetailsPage.tsx` |
| FIX-2 | A release in review can be edited and deleted | API: `assertCanWriteRelease` rejects with 409 unless status is DRAFT or VALIDATED; admins with `MANAGE_ALL_RELEASES` may edit in REVIEW only. Client: “Resume” becomes “View” and “Delete” disappears outside drafts; the wizard route redirects to the details page (LIFE-2, LIFE-4) | `api/src/modules/catalog-access/catalog-access.service.ts`, `columns.releases.tsx`, `ReleaseWizardPage.tsx` |
| FIX-3 | Submit, validate and delete ignore status | One `transition(release, to, actor)` with an allowed-transitions table; `/submit` only from DRAFT or VALIDATED; `/approve` re-validates and refuses the submitter; delete only DRAFT, as a soft delete (LIFE-1, LIFE-3) | `api/src/modules/releases/releases.service.ts`, `api/src/constants/release.constants.ts` |
| FIX-4 | Placeholder DDEX party IDs in production | Seed stops writing `ddexPartyId`; a migration nulls every `PLACEHOLDER_%` value; the Stores page shows “Not connected” instead (DDEX-3) | `api/src/seeds/store.seeds.ts`, `client/src/pages/stores/*` |
| FIX-5 | Generating XML records a send | Remove the `ddexMessageSentAt` update from generation; only the delivery module writes it | `api/src/modules/ddex/ddex-ern-generator.service.ts` |
| FIX-6 | Any user with `UPDATE_USER` can grant SUPER\_ADMIN | Assigning a role requires holding every permission that role contains; nobody changes their own roles; tests for both (RBAC-3) | `api/src/modules/users/users.service.ts`, `users.controller.ts` |
| FIX-7 | Slow wizard first load | Measure with the network panel and server timings. Fetch release, navigation, genres and stores in parallel; render the form when the release arrives; keep the API instance warm | `client/src/pages/releases/ReleaseWizardPage.tsx`, hosting config |
| FIX-8 | “Settings” menu item leads nowhere | Remove it until the Settings page ships (ACCT-2) | `client/src/containers/Navbar.tsx` |
| FIX-9 | Sign-in form rejected filled values as empty | Make the email and password inputs pick up autofill and programmatic input (register native inputs, or sync on `input` and `change` events); add a test that sets values without typing | `client/src/pages/authentication/Login.tsx`, `client/src/components/inputs/Input.tsx` |
| FIX-10 | Admin dashboard says “Create your first release” | With `MANAGE_ALL_RELEASES`, the summary covers the whole platform and adds review and delivery queues | `api/src/modules/dashboard/dashboard.service.ts`, `client/src/pages/dashboard/*` |
| FIX-11 | Imported releases exist outside the model | Commit `deliveredDate` with a migration; give imported releases `ReleaseStore` rows and a `Delivery` of type INSERT with source “import” so they appear in delivery and reporting | `api/src/entities/release.entity.ts`, `api/src/scripts/import-purpletape-releases.js` |

### Verification

Verification today is a status flag with no evidence and no memory, and nothing depends on it.

| ID | Gap | Change |
| --- | --- | --- |
| VER-1 | No evidence, no history | New `ContributorVerificationRequest` entity: contributor, requester, status (PENDING, NEEDS\_INFO, APPROVED, REJECTED), evidence (links to the artist’s official store or social profiles, an optional document in private storage, a note), reviewer, decision reason, timestamps. `Contributor.verificationStatus` is derived from the latest request |
| VER-2 | Rejection looks like “never asked” and stamps `verifiedById` | Add REJECTED and NEEDS\_INFO states; write reviewer fields on the request, not on the contributor; a rejected request can be reopened with new evidence |
| VER-3 | Reviewers decide blind | Verification queue shows the evidence, other contributors with the same name, and the requester’s history. Decisions use a fixed reason list plus a note. A request can be claimed so two reviewers do not collide |
| VER-4 | Releases ignore verification | A release can be submitted with a pending primary artist, but cannot be approved until every primary artist is verified. The review page shows this as a blocker. Mapping a contributor to an existing store artist ID requires verification |
| VER-5 | No rights confirmation on record | Submit requires a checkbox; store `rightsConfirmedAt`, `rightsConfirmedById` and the artist-agreement version on the release |
| VER-6 | Accounts are unverified | Email verification before the first submit (SEC-11). Identity and payout verification before the first payout, not before the first release (MONEY-8) |
| VER-7 | Review is one click | Review page gets the validation result, audio players, full-size artwork, a checklist, reject reasons from a fixed list, and a history of who did what (ADMIN-3, LIFE-7) |

### Roles and permissions

Access is decided by permissions and by nothing else. A role is a named set of permissions, a user can hold any number of roles, and what a user may do is the union of the permissions of every role they hold.

**The model**

- **Permission**: one action on one kind of thing (`APPROVE_RELEASE`, `MANAGE_DELIVERY`). Defined in code in `api/src/constants/permission.constants.ts` and seeded; never created at runtime.
- **Role**: a name, a description and a set of permissions (`role_permissions`, which exists). Roles are data: admins create, edit and delete them. A role has no behaviour of its own.
- **User roles**: a new `user_roles` join table (`userId`, `roleId`, `assignedById`, `assignedAt`; unique on user and role) replaces the single `users.role_id`. A migration copies each user’s current role into it and drops the column.
- **Effective permissions**: `PermissionResolver.forUser(userId)` returns the distinct permissions across all of the user’s roles, cached for 60 seconds and invalidated when the user’s roles or any of those roles’ permissions change.
- **Scope is separate from permission.** A permission says what a user may do; ownership or workspace membership says to which records. Reaching beyond one’s own records is itself a permission (`MANAGE_ALL_RELEASES` today), never a role check.

**Rules the code must follow**

- No authorisation decision reads a role name. No `roleName === 'SUPER_ADMIN'`, no role enum in a guard, a service, a query or a React component. Role names are for display. A lint rule and a CI grep enforce this in `api/src` and `client/src`.
- “Super admin” is simply the seeded role that holds every permission. It gets no bypass in `PermissionsGuard`; the seed keeps it complete when new permissions are added.
- Every guarded endpoint declares its permissions with `@Permissions(...)` (all required) or a new `@AnyPermission(...)` (one required). An endpoint with neither fails a test that walks the route table, unless it is on an explicit public list.
- The token carries the user id only. `roleName` and `permissions` leave the JWT payload.
- The client asks `GET /auth/me`, which returns `{ user, roles: [{ id, name }], permissions: string[] }`, and gates routes, navigation items, buttons and menu entries on `permissions` through one hook, `useCan(permission)`, and one wrapper, `RequirePermission`.
- Granting is itself permission-based: assigning roles to a user needs `ASSIGN_ROLE`, and editing a role needs `MANAGE_ROLE`. In both cases the actor must already hold every permission the role contains, so nobody can grant what they do not have. Nobody edits their own roles. The last user holding both `ASSIGN_ROLE` and `MANAGE_ROLE` cannot lose them.

| ID | Gap today | Change |
| --- | --- | --- |
| RBAC-1 | One role per user (`users.role_id`) | `user_roles` many-to-many with migration and backfill; `User.roles` relation; `PUT /users/:id/roles` takes a list of role ids and replaces `PATCH /users/:id/role`; invitations carry a list of role ids |
| RBAC-2 | Permissions frozen in a one-week token; `roleName` in the token and in client logic | `PermissionResolver` with the union and the cache; `JwtAuthGuard` attaches fresh permissions per request; token holds the id only; `GET /auth/me` as above. A role or permission change applies within 60 seconds (SEC-6) |
| RBAC-3 | Any `UPDATE_USER` holder can grant the top role | New `ASSIGN_ROLE` and `MANAGE_ROLE` permissions with the subset, self-edit and last-holder rules above; tests for each (replaces the role-name rule in SEC-3) |
| RBAC-4 | Role editing fails: the client calls endpoints that do not exist | `PATCH /roles/:id`, `DELETE /roles/:id`, `PUT /roles/:id/permissions`, `GET /permissions` grouped by area. Seeded roles carry `isSystem` and cannot be deleted or renamed, though their permissions follow the seed. The server sets `createdById`; remove it from `CreateRoleDto`. Deleting a role that users hold asks for confirmation and removes the assignments (ADMIN-5) |
| RBAC-5 | No permissions for whole areas | Add `READ_LABEL`, `MANAGE_LABEL`, `MANAGE_DEALS`, `READ_DELIVERY`, `MANAGE_DELIVERY`, `MANAGE_PARTNERS`, `REQUEST_TAKEDOWN`, `APPROVE_TAKEDOWN`, `READ_REPORTS`, `IMPORT_REPORTS`, `READ_EARNINGS`, `MANAGE_PAYOUTS`, `READ_AUDIT_LOG`, `ASSIGN_ROLE`, `MANAGE_ROLE`, `READ_ALL_CONTRIBUTORS`. Deals endpoints move from `UPDATE_RELEASE` to `MANAGE_DEALS`; `GENERATE_DDEX` folds into `MANAGE_DELIVERY`; `CREATE_ROLE`, `UPDATE_ROLE` and `DELETE_ROLE` fold into `MANAGE_ROLE` |
| RBAC-6 | Seeded roles are few and broad | Seed small, composable roles, since a user can hold several: Artist (own catalogue, `REQUEST_TAKEDOWN`, `READ_EARNINGS`), Reviewer, Verifier, Operations (delivery, partners, takedown approval), Finance (reports, earnings, payouts), User admin (users, invitations, `ASSIGN_ROLE`), Role admin (`MANAGE_ROLE`), Super admin (everything). A reviewer who also releases music holds Artist and Reviewer. The seed stays idempotent and is the source of truth for system roles |
| RBAC-7 | Client checks are partial and some pages are ungated | `useCan` and `RequirePermission` on every admin route (Review, Verification, Stores and partners, Delivery, Users, Roles, Reports); sidebar items, quick-create entries, row actions and buttons hidden without the permission; a no-access page for direct navigation. No client code compares a role name (ADMIN-1) |
| RBAC-8 | The user and role screens assume one role | User page: roles as a multi-select, and below it the effective permissions grouped by area, each showing which role grants it. Role page: a permission matrix grouped by area with a switch per permission and the list of users holding the role |
| RBAC-9 | Ownership is one `createdById` | Workspaces own catalogue records; membership gives scope, and what a member may do inside a workspace is again a set of permissions from workspace-level roles (ACCT-1, ACCT-5). Do this before the royalty work |
| RBAC-10 | No trace of who changed what | `AuditLog` written by an interceptor on every mutation, with an admin viewer behind `READ_AUDIT_LOG`. Role assignment, role edits, approvals, delivery and takedown actions are covered first (ADMIN-2) |

### Reporting back

| ID | Gap | Change |
| --- | --- | --- |
| RPT-1 | No place for sales data | `ReportFile` and `SalesLine` entities as in section 4, A8 |
| RPT-2 | No DDEX sales report import | DSR flat-file parser, idempotent on file hash, unmatched-row queue |
| RPT-3 | No statement pull from an API partner | `fetchReports()` per REST adapter, daily job |
| RPT-4 | No admin view of imports | Import list with row counts, matched and unmatched totals, and a re-run action |
| RPT-5 | Dashboard numbers are release counts only | Streams and revenue by month, store, territory and release from `SalesLine`; these feed MONEY-3 onward |

### Still open from the September plan and required before launch

OPS-1 (migrations), OPS-2 (env validation), OPS-4 (CI), OPS-7 (queue), SEC-1 (helmet, CORS allowlist, rate limits), SEC-2 (seed admin password), SEC-4 (DTOs), SEC-5 (upload limits), SEC-9 (private masters), MEDIA-1 to MEDIA-4 (server-side audio and artwork checks), ID-1 and ID-2 (real identifiers), MONEY-12 (the landing page promises earnings statements and payouts that do not exist yet).

## Design system

The interface takes its typeface from Google Sans, its controls and colour balance from Peekaboo, its page structure from Bonsai, and its status pills from RICA MIS. The Lens blue stays exactly `rgb(31, 98, 142)`. Most of it lands by editing tokens and utilities in `client/src/index.css` and `client/src/components/ui/button.tsx`.

### References and what is taken from each

| Reference | Taken | Left out |
| --- | --- | --- |
| [Peekaboo](https://peekaboo.co.rw/) (read in Chrome, computed styles) | Text input, select, combobox and primary button: 36px fields, 13px regular text, 12px side padding, 1px `#e2e2e2` border, 8px radius, placeholder `#6e6e6e`; primary button filled, 40px, 20px side padding. The colour balance: a white page, the primary colour as a solid fill in a few places only, neutral grays for lines and surfaces, a tint used rarely | Secondary buttons; the solid option highlight with a double ring in menus |
| [Bonsai on Mobbin](https://mobbin.com/apps/bonsai-web-4fc6634a-9928-40be-a9f2-0cd1d88a3b5b/c155db88-462f-47d6-b10e-fef6f9a7be6c/flows) (Home and Creating an invoice flows) | Page structure: light sidebar with a switcher, search, grouped navigation and utilities at the foot; a top bar with breadcrumb and quick-create; a home page of stat tiles then panels; small modals for creating things; an editor with the document in the centre and an Overview and Setup rail on the right | Gradient backgrounds, fully rounded buttons, heavy selection effects, notes with a thick left border |
| RICA MIS inspections table (screenshot) | Status pills: solid colour, white text, squared corners, one word or two | Its green as a colour; Lens statuses use the Lens palette |

### Rules

- **Regular weight carries everything.** Hierarchy comes from size, from black against gray, and from space.
- **13px is the reading size** for text, buttons, inputs and placeholders alike.
- **White first.** The page, the top bar, forms and tables are white. Gray is for the sidebar, tiles inside a panel and read-only fields.
- **The primary colour is a solid fill in five places:** the primary button, the public site’s header bar, checked boxes and switches, the focus ring, and the “in review” family of status pills. As text it is used for links. It is never a page or panel background in the app.
- **Radius is `md` almost everywhere.** Fields and buttons are the exception at 8px, borrowed from Peekaboo.
- **A line is one hairline.** No thick borders, no left accent stripes, no box inside a box.

### Tokens

Replace the matching declarations in `client/src/index.css`.

```css
@theme inline {
  --font-sans: 'Google Sans', system-ui, sans-serif;
  --radius-sm: 0.25rem;
  --radius-md: 0.375rem;   /* 6px: the default for everything */
  --radius-lg: 0.5rem;     /* 8px: fields and buttons only */
}

:root {
  /* Brand: unchanged */
  --signal: rgb(31, 98, 142);      /* #1F628E */
  --signal-hover: #174a6b;
  --signal-soft: #eaf1f6;          /* selected option, selected row, info note */

  /* Ink, paper and neutral grays (Peekaboo's values) */
  --ink: #000000;
  --paper: #ffffff;
  --canvas: #ffffff;               /* was #f4f5f6 */
  --surface: #f3f3f3;              /* tiles inside a panel, hover rows, read-only fields */
  --surface-hover: #e2e2e2;
  --surface-sunken: #fafafa;       /* sidebar, editor backdrop */
  --muted: #6e6e6e;                /* secondary text and placeholders */
  --placeholder: #6e6e6e;
  --line: #e2e2e2;                 /* every hairline, including field borders */
  --line-strong: #afafaf;          /* field border on hover */
  --line-field: var(--line);
  --line-hover: var(--line-strong);
  --disabled-fg: #afafaf;

  /* Status fills: white text on each is above 4.5:1 */
  --status-neutral: #4b5563;       /* draft, ongoing, taken down */
  --status-pending: #c2410c;       /* waiting on someone */
  --status-info: var(--signal);    /* in review, approved, delivering */
  --status-success: #2e7d32;       /* delivered, live, verified */
  --status-danger: #b42318;        /* failed, rejected */
  --danger: #b42318;  --danger-hover: #912018;  --danger-soft: #fdecea;
  --success: #2e7d32; --success-soft: #eaf4eb;
  --warning: #c2410c; --warning-soft: #fdf0e8;

  /* Shape */
  --radius-control: var(--radius-lg);  /* inputs, textarea, select, combobox, buttons */
  --radius-card: var(--radius-md);     /* tiles, panels, menus, modals, pills, nav items, tooltips */
  --control-sm: 28px;
  --control-md: 36px;              /* fields and in-app buttons; was 40 */
  --control-lg: 40px;              /* a form's submit button and the landing page; was 48 */
  --nav-open: 224px;
  --nav-collapsed: 56px;

  /* Shadows: menus and modals only */
  --shadow-menu: 0 4px 16px rgba(0, 0, 0, 0.16);
  --shadow-modal: 0 8px 40px rgba(0, 0, 0, 0.24);
  --ring-signal: 0 0 0 3px rgba(31, 98, 142, 0.15);
}
```

In Tailwind terms: `rounded-md` is the class to reach for. `rounded-lg` appears only inside `field-chrome` and `buttonVariants`. `rounded-full` is for avatars, switches and dots. `rounded-xl` and larger are not used.

One trade-off to know: Peekaboo’s `#e2e2e2` field border is light against white, well under the 3:1 contrast usually asked of a control’s edge. The label above each field, the darker border on hover and the blue border and ring on focus carry the affordance. Section 12 lists it as a decision.

### Type

Google Sans replaces DM Sans everywhere, landing page included. It is open source under the SIL Open Font License and published on Fontsource as a variable font with weight, grade and optical-size axes ([source](https://fontsource.org/fonts/google-sans/about)).

- Install the Fontsource variable package for Google Sans and import it once at the top of `client/src/index.css`; remove `@fontsource/dm-sans` from `client/package.json` and its three imports. Use the family name the package’s CSS declares.
- Replace every `'DM Sans'` in `index.css` (`--font-sans`, `--font-serif`, `--font-family-sans`, `--font-family-serif`). Delete the serif aliases; there is one family.
- `body { font-size: 0.8125rem; line-height: 1.5; font-weight: 400; font-optical-sizing: auto; }` and `h1, h2, h3, h4, h5, h6 { font-weight: 400; }`.

| Utility | Size / line height | Weight | Used for | Was |
| --- | --- | --- | --- | --- |
| `type-page-title` | 18 / 24 | 400 | One per page | 22, 500 |
| `type-card-title` | 14 / 20 | 400 | Panel and section titles | 16, 500 |
| `type-body` | 13 / 20 | 400 | Text, table cells, buttons, inputs, placeholders | 14 |
| `type-body-sm`, `type-label`, `field-label` | 12 / 16 | 400, ink | Field labels, table headers, captions, pills | 13, 500 on labels |
| `type-meta`, `field-help` | 12 / 16 | 400, muted | Descriptions, timestamps, help text, sidebar group labels | 12 |
| `type-metric` | 22 / 26 | 400 | Stat tile figures | 28, 500 |
| `type-h3` | 16 / 22 | 400 | Rare sub-page headings | 20, 500 |
| `type-hero` | clamp(2rem, 1.4rem + 2.6vw, 3.25rem) / 1.05 | 400 | Landing hero | up to 4.5rem, 500 |
| `type-display` | clamp(1.625rem, 1.3rem + 1.4vw, 2.25rem) / 1.15 | 400 | Landing section heads, 404 | up to 3rem, 500 |
| `type-h2` | clamp(1.25rem, 1.1rem + 0.6vw, 1.625rem) / 1.25 | 400 | Landing | up to 2rem, 500 |
| `type-lead`, `type-body-lg` | 16 / 26 and 15 / 24 | 400 | Landing copy | 18 and 16 |
| `type-price` | clamp(1.5rem, 1.2rem + 1.2vw, 2rem) / 1 | 400 | Pricing | up to 2.5rem, 500 |

- 12px is the floor.
- Weight 500 is allowed in exactly two places: a money total the user must not misread, and the release title on the review-and-submit screen. Never on labels, headings, buttons, navigation, table headers or pills.
- The 253 `text-[Npx]` classes in the client are replaced by these utilities.
- Sentence case everywhere; no all-caps labels.
- Optional fields say “(optional)” in muted text; required fields carry no asterisk.

### Controls

| Control | Spec | File |
| --- | --- | --- |
| Text input, select trigger, combobox trigger, date picker | `field-chrome`: 36px high, 13px regular, 12px side padding, white, 1px `--line`, 8px radius, no shadow. Placeholder `--muted`. Hover: border `--line-strong`. Focus: border `--signal` and `--ring-signal`. Invalid: border `--danger`. Disabled or read-only: `--surface` fill, muted text. A trailing icon sits 12px from the edge with 40px of right padding on the input | `client/src/index.css` (`field-chrome`), `components/inputs/Input.tsx`, `Select.tsx`, `Combobox.tsx`, `DatePicker.tsx`, `PhoneField.tsx` |
| Textarea | Same chrome; 12px padding all round; minimum 88px; vertical resize only | `components/inputs/TextArea.tsx` |
| Field label and help | Label above at 12px ink, 6px gap; help and error below at 12px, error in `--danger` | `field-label`, `field-help` |
| Menu (select, combobox, row actions) | White, 1px `--line`, `md` radius, `--shadow-menu`, 4px inner padding. Option: 34px, 13px, 8px padding, `md` radius. Hover or keyboard focus: `--surface`. Selected: `--signal-soft` fill with a check at the right, ink text. No ring, no solid fill | `components/ui/select.tsx`, `command.tsx`, `popover.tsx` |
| Primary button | Filled `--signal`, white 13px regular text, 8px radius, no shadow. 36px with 16px side padding in the app; 40px with 20px side padding as a form’s submit button and on the landing page. Hover `--signal-hover`. One per view | `components/ui/button.tsx` |
| Other buttons | Secondary: `--surface` fill, ink text, no border, `--surface-hover` on hover. Ghost: transparent. Destructive: `--danger` fill. Same heights and 8px radius as primary. No arrow glyphs in labels | `components/ui/button.tsx` |
| Checkbox and switch | Checked: `--signal` fill, white mark. Unchecked: white with a `--line-strong` border (checkbox) or `--surface-hover` track (switch). Checkbox radius `sm` | `components/ui/checkbox.tsx`, new `switch.tsx` |

### Status pills

A status is a solid pill with white text, as in the RICA MIS reference: 22px high, 8px side padding, 12px regular, `md` radius, no border, no icon, no dot. `StatusBadge` takes a status and resolves the label and colour from one map; no page picks colours itself.

| Colour | Token | Release | Per-store delivery | Verification | Other |
| --- | --- | --- | --- | --- | --- |
| Gray | `--status-neutral` | Draft, Taken down | Queued, Taken down | Not verified | Inactive, Revoked |
| Orange | `--status-pending` | Takedown requested | Needs attention | Pending, Needs info | Invitation pending |
| Blue | `--status-info` | Ready, In review, Approved, Delivering | Processing |  |  |
| Green | `--status-success` | Delivered, Live | Delivered, Live | Verified | Active, Paid |
| Red | `--status-danger` |  | Failed | Rejected | Failed |

Labels are sentence case and at most two words. A table cell holds one pill; a second fact goes in its own column, as the reference does with Status and Inspector Response.

### Structure

The app adopts Bonsai’s arrangement of a page. Each part below is a shared component, so every page gets the same skeleton.

```
+---------------+------------------------------------------------------------+
| [L] Lens    v |  Releases / Daybreak                         [+]   (avatar) |
| [ Search  K ] +------------------------------------------------------------+
|               |                                                            |
|  Home         |  Page title                                  [ Primary ]   |
|  Releases     |  One-line description                                      |
|  Contributors |                                                            |
|               |  +-----------+ +-----------+ +-----------+ +-----------+   |
| Catalogue     |  | Label     | | Label     | | Label     | | Label     |   |
|  Tracks       |  | 12        | | 3         | | 0         | | 1         |   |
|  Labels       |  | sub-line  | | sub-line  | | sub-line  | | sub-line  |   |
|  Lyrics       |  +-----------+ +-----------+ +-----------+ +-----------+   |
|               |                                                            |
| Operations    |  +---------------------------+ +-----------------------+   |
|  Review       |  | Panel title     [range v] | | Panel title           |   |
|  Delivery     |  | table, chart or one empty | |                       |   |
|  Reports      |  | state with one action     | |                       |   |
|               |  +---------------------------+ +-----------------------+   |
|  Settings     |                                                            |
|  Help         |                                                            |
+---------------+------------------------------------------------------------+
```

- **Sidebar** (`containers/Sidebar.tsx`): 224px, `--surface-sunken` with a hairline on its right edge; 56px collapsed. Top: the account or workspace switcher, then a search field that opens the command palette (`cmdk` is installed). Then ungrouped everyday items, then groups under a 12px muted label, then Settings and Help pinned to the foot. Items are 32px, 13px regular, icon 16px, `md` radius. Active item: `--surface` fill and ink text; inactive: muted text. No blue fill, no stripe, no guide line beside sub-items. Each item and group appears only if the user holds one of its permissions; an empty group is not rendered.
- **Top bar** (`containers/Navbar.tsx`): 48px, white, hairline below. Left: breadcrumb (home icon, section, record). Right: a “+” quick-create menu listing what this user may create, then the avatar menu. On editor pages the page’s actions sit here too.
- **Page header** (new `components/layout/PageHeader.tsx`): title, one muted line, one primary action at the right.
- **Stat tiles** (new `components/layout/StatTile.tsx`): a row of up to four, each a white tile with a hairline and `md` radius: 12px muted label, 22px figure, 12px muted sub-line. Used on Home and at the head of list pages where a count helps.
- **Panels** (`SectionCard`, `panel` variant): white, hairline, `md` radius, 20px padding, title at 14px with an optional control at the right. Panels sit on the white page in a one or two column grid. Nothing framed goes inside a panel; grouping inside uses a `--surface` tile.
- **Forms** use the `open` variant: no frame, sections separated by 32px, two columns with a 16px gap. They fill the page up to its 1280px limit; a field alone in its section spans the row.
- **Tables**: inside a panel or directly on the page, never both. Header 12px muted with a hairline below, 44px rows, hairline between rows, hover `--surface`. A filter row (search and filters) sits above the table, not inside its header.
- **Create in a modal** for small records (contributor, label, invitation, role): 440px, title, two to four fields, then the action row. Full pages are for records with real length (a release, a track).
- **Action row** (`ActionRow` in `components/layout/PageFooter.tsx`): every form, page and modal ends with Cancel or Back at the far left and the main action at the far right, both the same height. A single action sits at the right.
- **Editor pages** (release wizard, track, release details, review): top bar with breadcrumb and actions; the document filling the space beside the rail, up to 1280px, on `--surface-sunken`; a 320px right rail in white with a hairline on its left, holding an Overview block (key facts and the status pill) and a collapsible Setup block of compact rows, each a label with a switch, a value or an Edit link. Under 1024px the rail becomes a sheet opened from the top bar.
- **Empty states**: one sentence and one secondary button, centred in the panel. No illustration.
- **Public site**: the header is a solid `--signal` bar with white links; the current page is a white pill with `--signal` text; “Create free account” is a white button. The rest of each public page is white.
- **Not taken from Bonsai**: gradient backgrounds, fully rounded buttons, ringed or heavily tinted selections, and notes with a thick left border. A note is a `--surface` or soft status fill with an icon, `md` radius, no border.

### Motion

Keep motion that answers an action: menus, disclosures, the rail updating. Remove scroll-reveal on the landing page except the hero’s store list; `prefers-reduced-motion` already switches it off.

### Keeping it from drifting back

Add `client/scripts/check-design.mjs` and run it in CI. It fails the build when it finds, outside an allowlist file: `text-[` with a pixel value; `font-medium`, `font-semibold` or `font-bold`; `border-l-` or a border wider than 1px; a `shadow-` class other than the two shadow tokens; `rounded-xl` or larger; `rounded-lg` outside the field and button files; `gradient`; `uppercase`; `DM Sans`; or a hex colour in a `.tsx` file. Counts on 21 December 2026 to burn down: 253 arbitrary text sizes, 25 `font-medium`, 25 shadow classes, 61 `card-framed` uses.

Order of work: font and tokens first (one PR, every page shifts at once), then `field-chrome` and `button.tsx`, then `StatusBadge`, then the shell (sidebar, top bar, page header, tiles, panels), then a codemod for `text-[Npx]`, then the page-by-page sweep in section 10.

## Release wizard redesign

The wizard goes from six steps and roughly sixty inputs to three steps where a single needs nine inputs. Regions, stores, deals, rights lines, labels and codes are filled by defaults the artist can see in one line and change in place, and can ignore entirely.

### What an artist does today

Create (title, type) → Overview (22 fields, plus labels and related releases) → Upload tracks, then a separate page per track (about 14 fields, rights controllers, credits) → Contributions → Regions (249 countries) → Stores and a DDEX deals form (8 fields per deal) → Preview, validate, submit. Each step saves, completes a navigation record on the server, then creates the next one.

### The new flow

| Step | The artist provides | The system does |
| --- | --- | --- |
| 1. Music | Drops audio files and a cover image | Creates one track per file in drop order, titles from tags or file names, reads duration and format, checks audio and artwork rules and shows pass or fail per file |
| 2. Details | Release title, main artist, genre, language, release date, explicit or not; per track: title confirmed, who wrote it | Sets type from track count, prefills from the last release, generates everything in the defaults table |
| 3. Review and submit | Reads the summary, ticks the rights confirmation, submits | Validates, assigns codes, moves the release to review |

For a single from a returning artist, step 2 arrives with artist, genre and language already filled, so the path is: drop two files, type a title, pick a date, confirm, submit.

### Defaults

Applied on the server by a new `applyReleaseDefaults(release, context)` in `api/src/modules/releases/release-defaults.service.ts`, at creation and again at submit for anything still empty. Each default is visible on the Review step and editable from a disclosure.

| Setting | Default | Where the artist can change it |
| --- | --- | --- |
| Territories | Worldwide (`territoryMode = WORLDWIDE`, no country list stored) | “Where it’s available” disclosure: worldwide, only these countries, or everywhere except; countries grouped by continent |
| Stores | Every active store that has a delivery route, and new stores as they are added (`autoAddNewStores = true`) | “Stores” disclosure: grouped list with a switch each |
| Deals | Generated: subscription streaming, ad-supported streaming, download; from the release date; standard price tier | Not shown to artists. Admins see “Advanced deals” on the review page |
| Release type | 1 to 3 tracks single, 4 to 6 EP, 7 or more album (the existing `RELEASE_TYPE_TRACK_LIMITS`) | Details, as a select |
| Release date | “As soon as possible”: today plus the partner lead time (start with 7 days; make it config) | Date picker; a date sooner than the lead time shows a warning, not an error |
| Original release date | Same as the release date | “Released before?” switch reveals the field |
| Pre-order | Off | “Pre-order” disclosure |
| © and ℗ lines | Release year and the label name, or the main artist’s name when there is no label | “Rights” disclosure |
| Production year | The release year | Hidden; follows the release date |
| Label | The workspace’s default label, or none (the artist is shown as the label) | “Label” disclosure; multi-label stays under it |
| Metadata language | English | Not shown |
| UPC and ISRCs | Assigned at submit | “I already have codes” disclosure, validated |
| Catalog number | Generated | Admin only |
| Explicit | Not explicit; the release is explicit if any track is | Per-track switch |
| Track numbers and discs | Drop order, one disc | Drag to reorder |
| Preview clip | Starts at 30 seconds or the store default | Per-track “More” |
| Sound recording type | Musical work | Not shown |
| Rights controller | The label or main artist, 100%, worldwide | Admin only |
| Songwriter | Offered as “Written by the main artist” in one click per track, applied to all tracks on request | Per-track credits |
| Version, GRid, keywords, description, marketing note, related releases, territory title overrides | Empty | One “More options” disclosure at the foot of Details |

### Layout

The wizard is an editor page in the section 8 structure: breadcrumb and stepper in the top bar, the form as a document in the centre, and a right rail with Overview above Setup. Everything skippable lives in Setup with its default already showing. No tab bar, no “Current section” box, no page card.

```
 Releases / New release          1 Music   2 Details   3 Review          Saved 12:04
+--------------------------------------------------+------------------------------+
|                                                  |  Overview                    |
|  Release                                         |  [cover]  Daybreak           |
|  Title [______________]  Main artist [______ v]  |           Imena              |
|  Genre [______ v]        Language    [______ v]  |  Status         [ Draft ]    |
|  Release date  (o) As soon as possible           |  Type           Single       |
|                ( ) On a date [____________]      |  Release date   29 Dec 2026  |
|                                                  |  Ready          3 of 4       |
|  Tracks                                          +------------------------------+
|  1  Daybreak            3:41     Explicit ( )    |  Setup                     ^ |
|     Written by [ Main artist  v ]     More       |  Stores         All 15  Edit |
|                                                  |  Available in   Worldwide    |
|                                                  |  Pre-order             ( )   |
|                                                  |  Rights     2026 Imena  Edit |
|                                                  |  Label          None    Edit |
|                                                  |  My own codes          ( )   |
|                                                  |  More options           Edit |
|  [ Back ]                        [ Continue ]    |                              |
+--------------------------------------------------+------------------------------+
```

- **Top bar**: breadcrumb at the left, the three step names in the middle (current in ink, others muted, completed ones are links; “Step 2 of 3” on phones), the saved time at the right.
- **Document column**: fills the space beside the rail, up to 1280px, on `--surface-sunken`, white, open sections, fields in the section 8 chrome.
- **Overview** (`ReleaseOverviewRail.tsx`): cover thumbnail, title and artist, the status pill, type, release date, and a readiness count. Opening the count lists what is missing; each item scrolls to and focuses its field.
- **Setup** (`ReleaseSetupRail.tsx`): one compact row per default from the table above. A row shows the current value and either a switch (pre-order, own codes, released before) or an Edit link that expands the row in place (stores, territories, rights, label, more options). An artist who never touches Setup still submits a complete release.
- **Footer of the document**: “Back” at the far left and one primary at the far right. The primary reads “Continue” on the first two steps and “Submit for review” on the third.
- **Under 1024px** the rail becomes a sheet opened from a “Setup” button in the top bar, and Overview collapses to one line under the stepper.
- **Review** is a read-only sheet (`KeyValueList`, not disabled inputs) with an “Edit” link per section, blockers listed at the top with links, and the rights checkbox directly above the button.
- **After submit**: a confirmation page with what happens next and the per-store status list, replacing the return to the table.

### Behaviour

- **Autosave.** Each field group saves 800ms after the last change through one `PATCH /releases/:id`; the footer shows “Saving” then “Saved 12:04”. Leaving with a failed save prompts. “Save and continue” only navigates.
- **Readiness replaces step bookkeeping.** `GET /releases/:id/readiness` returns `[{ section, field, code, message, severity }]` from the same rules as validation. The stepper, the Overview rail and the Review blockers read it. Stop creating and completing `ReleaseNavigationFlow` rows from the client; keep the table until a later migration removes it.
- **Uploads in place.** Files upload from the Music step with per-file progress and can continue while the artist moves to Details. Track editing happens inline or in a side panel; `ManageReleaseTrack` stays as the deep editor for admins.
- **Plain words.** “© line” and “℗ line” with a one-line hint, never “Control Line” or “Performance Line”. No “DDEX”, “ERN”, “GRid” or “deal” in artist copy. An action keeps its name: the button says “Submit for review” and the toast says “Submitted for review”.
- **Locked after submit.** The wizard route redirects to the release page unless the release is DRAFT or VALIDATED (FIX-2).
- **Errors point somewhere.** A failed validation lists each problem with a link to its field; the Review banner uses the danger fill, no border.

### API changes

| Endpoint | Change |
| --- | --- |
| `POST /releases` | Accepts an empty body and returns a draft with defaults applied; title and type become optional at creation. The create modal goes away: “Create release” opens the Music step directly |
| `PATCH /releases/:id` | One atomic save for overview fields, genres, territory scope, store selection and label in a transaction; replaces `/overview`, `/territories`, `/genres` and the stores assignment for the wizard (WIZ-10) |
| `POST /releases/:id/tracks/bulk` | Creates tracks from registered uploads in order |
| `GET /releases/:id/readiness` | Structured issues (WIZ-20) |
| `POST /releases/:id/submit` | Requires `rightsConfirmed: true`; applies defaults, generates deals, validates, assigns UPC and ISRCs, transitions to REVIEW in one transaction |
| `validateReleaseContent` | Drop the rules the defaults now satisfy from the artist’s path (metadata language, production year, at least one deal, at least one store); keep them as assertions after defaults are applied |

### Client files

- Replace `ReleaseWizardPage.tsx`, `containers/releases/ReleaseNavigationPanel.tsx` and `ReleaseProgressNavigation.tsx` with `ReleaseWizardShell.tsx`, `WizardStepper.tsx`, `ReleaseOverviewRail.tsx, ReleaseSetupRail.tsx` and `WizardStepFooter.tsx`.
- New steps: `wizard-steps/MusicStep.tsx`, `DetailsStep.tsx`, `ReviewStep.tsx`. Reuse `useReleaseOverviewForm`, `useReleaseSelection`, `useWizardStepNavigation` (simplified to local navigation), `WizardQueryError`, and the upload hook `useTrackAudioUpload`.
- Move into disclosures inside `DetailsStep`: `ReleaseWizardRegions` (as `TerritoryScopeField`), `ReleaseWizardStores` (as `StoreSelectionField`), `ReleaseLabelsSection`, `RelatedReleasesSection`, `ReleaseTerritoryDetailsSection`.
- Delete from the artist path: `ReleaseWizardDealsSection.tsx`, `CreateRelase.tsx`, the six-step constants in `static-release-navigation.constants.ts`.
- Tests: a component test per step, and an end-to-end test that creates a single with two files and four typed values and reaches REVIEW.

### Acceptance

- A new single can be submitted with: two file drops, a title, a main artist, a genre, a language, a release date choice, a songwriter choice and the rights tick. Nothing else is required.
- No step shows more than one primary button.
- Regions and stores are never opened on that path, and the submitted release is worldwide on every routed store.
- Reloading mid-flow loses nothing.
- The same flow works at 375px wide.

## UI coherence sweep

After the tokens land, each page needs a short pass to remove what the tokens cannot: nested boxes, extra primary buttons, admin vocabulary and inconsistent headers. One PR per row, with before and after screenshots at 375px and 1440px.

| Page | Files under `client/src/` | Change |
| --- | --- | --- |
| App shell | `containers/UserLayout.tsx`, `Sidebar.tsx`, `Navbar.tsx` | The Bonsai arrangement from section 8: light 224px sidebar with search and grouped items, 48px top bar with breadcrumb and quick-create. Rail labels render with the icons on first paint (they arrived late on the live site). Add Labels, Lyrics, Delivery and Reports entries behind permissions (CAT-2). Remove the sub-navigation guide line. Account menu loses “Settings” until it exists |
| Page header | new `components/layout/PageHeader.tsx` | One component for title, description and the single primary action; replaces the hand-built headers on Releases, Review, Stores, Contributors, Users, Roles |
| Dashboard | `pages/dashboard/*` | First-run state keeps its three steps but as plain numbered text, since it is a real sequence. With data: four stat tiles in a row, then panels, then recent releases as a table. Admins get review and delivery queues (FIX-10) |
| Releases list | `pages/releases/ReleasesPage.tsx`, `hooks/releases/columns.releases.tsx` | Columns: cover thumbnail and title, main artist, type, release date, status. Drop “No”, “Parental advisory” and the catalog number from the default view. Row click opens the release; the menu holds only what the status allows. Dates as “18 Dec 2026” |
| Release page | new `pages/releases/ReleaseDetailsPage.tsx` | The editor layout: tracks, credits and history in the centre; the Overview rail with the status pill and the per-store list on the right. Actions by status: Continue, Request a change, Request takedown |
| Wizard | section 9 | Replaces the tab bar, the section box and the page card |
| Track editor | `pages/tracks/ManageReleaseTrack.tsx`, `pages/tracks/components/*` | Summaries use `KeyValueList`, not read-only inputs (`TrackDetailsSummary.tsx`, `TrackRightsSummary.tsx`). “Sound recording type (DDEX)” and rights controllers move behind an admin-only disclosure |
| Review queue and detail | `pages/releases/review/*` | Queue gains the submitter, age in review and verification state. Detail follows VER-7; Approve is the one primary, Reject is secondary and asks for a reason |
| Contributors | `pages/contributors/*` | List: name, type, verification as dot and word, releases. Verification request is a form with evidence (VER-1). Thirteen files with mixed header styles move to `PageHeader` and open sections |
| Stores | `pages/stores/*` | Becomes “Stores and partners” for operations: stores with their route and connection state; partners with sandbox state and last delivery. DDEX party ID, protocol and endpoint columns leave the table |
| Delivery | new `pages/delivery/*` | Deliveries table and a detail page with the event timeline (section 3) |
| Users and invitations | `pages/users/*` | Table pass; role shown as text; deactivate replaces delete (ADMIN-4) |
| Roles | `pages/roles/*` | A permission matrix grouped by area with a switch per cell; system roles protected; the user page takes several roles (RBAC-4, RBAC-8) |
| Profile and settings | `pages/profile/UserProfilePage.tsx` | One Settings page with Profile, Security and Notifications sections (ACCT-2) |
| Sign in, sign up, invitation, reset | `pages/authentication/*`, `components/layout/AuthLayout.tsx` | White page, 360px form, no card, no shadow, no rule under the intro (`.auth-card > h1 + p` in `index.css`). The sign-in line reads “Use your email and password to open your catalogue.” until analytics and payouts exist. Autofill fix (FIX-9) |
| Landing | `pages/landing/*` | New type scale at weight 400 (12 `font-medium` uses here). The hero card loses its frame and sits on `--surface`. Scroll reveals removed except the hero list. Claims about statements and payouts are marked “coming” or removed (MONEY-12) |
| 404 and errors | `pages/common/*` | `type-display` at the new size; drop the “Error 404” label above the heading; keep the two buttons, one primary |
| Tables everywhere | `components/table/*`, `components/ui/table.tsx` | Section 8 table spec; empty states with an action (UI-4) |
| Modals | `components/modals/*`, `components/ui/dialog.tsx` | Every modal has Cancel; destructive confirmations name the thing being deleted |

Checks for every row: one primary button in view, no box inside a box, no text under 12px, no weight above 400 outside the two allowed cases, keyboard focus visible on every control, and the page works at 375px. All copy changes go through client/src/i18n/messages.ts, in every language it carries.

## Work plan

Eight phases, ordered so that each one leaves production better and nothing waits on a partner contract until phase 4. Phases 1, 2 and 3 can run in parallel with one person on the API and one on the client. Tasks are sized to one pull request.

### Phase 0: stop the damage

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| FIX-2, FIX-3 | Status guards and edit lock | Writes to a release in REVIEW or later return 409; `/submit` from REVIEW returns 409; only drafts delete; unit tests cover the transition table; the list menu matches status | none |
| FIX-6 | Role escalation | Tests prove a user cannot assign a role containing a permission they lack, and nobody edits their own roles | none |
| FIX-4, FIX-5 | Placeholder party IDs and false send timestamps | No `PLACEHOLDER_` value in the database; generating XML changes no `ReleaseStore` column | none |
| FIX-1, FIX-8 | Dead links | No menu item leads to a 404 | none |
| FIX-7, FIX-9 | Wizard load time and sign-in autofill | Wizard form visible within 2 seconds on a warm API; sign-in succeeds with autofilled values | none |
| OPS-1, OPS-2, OPS-4 | Migrations, env validation, CI | `synchronize: false`; baseline migration; boot fails on missing config; CI runs lint, typecheck, tests and build on every PR | none |

### Phase 1: design tokens and components (client)

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| UI-7 | Tokens and type utilities in `index.css` | Section 8 values in place; Google Sans installed and DM Sans removed; `600.css` import removed; all `type-*` utilities at weight 400 | none |
| UI-8 | Button, field, table, status, section, modal | Section 8 component specs; Storybook-style demo page at `/dev/components` in development builds | UI-7 |
| UI-9 | Codemod arbitrary text sizes and weights | Zero `text-[Npx]`; `font-medium` only in the two allowed places | UI-7 |
| UI-10 | `check-design.mjs` in CI | Build fails on a banned class | UI-9, OPS-4 |
| UI-11 | Shell: rail, top bar, `PageHeader` | Section 10 rows “App shell” and “Page header” | UI-8 |
| UI-12 to UI-20 | Page sweep, one PR per row of section 10 | Row checks pass with screenshots | UI-11 |

### Phase 2: wizard v2

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| WIZ-29 | `applyReleaseDefaults` and `territoryMode` | Defaults table in section 9 covered by unit tests; migration backfills `territoryMode` from existing lists | OPS-1 |
| WIZ-30 | Deals generator; remove the artist deals form | A release with no hand-made deals passes validation after defaults; admins can view generated deals | WIZ-29 |
| WIZ-31 | `PATCH /releases/:id` atomic save | Overview, genres, territory scope, stores and label saved in one transaction; old endpoints kept for one release | OPS-1 |
| WIZ-32 | `GET /releases/:id/readiness` | Structured issues with section and field for every validation rule | none |
| WIZ-33 | Bulk track creation from uploads; server-side audio probe | One track per file; duration, sample rate, bit depth and checksum read on the server (MEDIA-1 to MEDIA-3) | OPS-7 for the probe job |
| WIZ-34 | Shell, stepper, Overview and Setup rail, footer | Section 9 layout; autosave with saved time; unsaved-changes guard | UI-8, WIZ-31, WIZ-32 |
| WIZ-35 | Music step | Multi-file drop, per-file progress and QC result, cover drop with checks (MEDIA-4, MEDIA-5) | WIZ-33, WIZ-34 |
| WIZ-36 | Details step with disclosures | Section 9 acceptance for required inputs; stores and territories never required | WIZ-29, WIZ-34 |
| WIZ-37 | Review step, submit with rights confirmation, confirmation page | One primary; blockers link to fields; `rightsConfirmedAt` stored (VER-5) | WIZ-32, WIZ-34 |
| WIZ-38 | Remove the old wizard and navigation-flow writes | Old step files deleted; end-to-end test for a single passes | WIZ-35 to WIZ-37 |

### Phase 3: delivery core (no partner needed)

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| OPS-7 | Queue behind a `JobQueue` interface | Jobs retry with backoff; failed jobs visible to admins | OPS-1 |
| DLV-8 | Delivery entities and migrations | Section 3 data model; `Store` delivery columns backfilled into `StoreRoute` and dropped | OPS-1 |
| DLV-9 | `DeliveryService`, status rules, `transition()` | Status table in section 3 covered by tests; approve enqueues deliveries (replaces DLV-1, DLV-3) | DLV-8, OPS-7, FIX-3 |
| ID-1, ID-2 | UPC pool and ISRC allocation | No `LNS` value in `upc`; codes assigned at submit; user-supplied codes validated | OPS-1 |
| DDEX-6 | ERN 4.3 rewrite | Section 4 A2; replaces DDEX-1 | DLV-8 |
| DDEX-7 | XSD validation and golden files | Section 4 A3; seven golden files validate; replaces DDEX-2 | DDEX-6 |
| DLV-10 | Package builder and manual adapter | An approved release yields a downloadable zip with XML, audio and art, hashes verified (replaces DLV-2) | DDEX-7, SEC-9 or the Cloudinary fallback |
| DLV-11 | Admin delivery pages; artist per-store status | Section 3 surfaces (replaces DLV-6, DLV-7) | DLV-9, UI-8 |
| LIFE-6 | Takedown request and approval | Artist requests, operations approves, a TAKEDOWN delivery is created | DLV-9, RBAC-5 |

### Phase 4: REST adapter

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| REST-1 | `rest-adapter.base.ts` | Auth, retries, rate limit, idempotency, redacted logs, unit tests with a mock server | DLV-9 |
| REST-2 | First partner adapter and mapper against its sandbox | Section 5 B2 flow end to end in sandbox for a single and an album; mapper has a test per field row | REST-1, partner sandbox access |
| REST-3 | Webhook endpoint and parser | Signature verified; duplicate events ignored; a sandbox event moves a `ReleaseStore` to LIVE | REST-2 |
| REST-4 | Polling fallback and alerts | A delivery with no webhook reaches LIVE by polling; a stuck one raises an alert after 21 days | REST-2 |
| REST-5 | Update and takedown | Changed metadata resends; takedown removes the listed stores | REST-2, LIFE-6 |
| REST-6 | Go live | One real release reaches a store URL; route switched on for all stores the partner carries | REST-3 to REST-5, a signed agreement |

### Phase 5: DDEX transport

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| DDEX-8 | Obtain the DPID; required config | `DDEX_SENDER_DPID` set in every environment; no fallback | none |
| DDEX-9 | SFTP adapter | Section 4 A6 against a local SFTP container in tests; manifest written last; `sentAt` set after confirmation | DLV-10 |
| DDEX-10 | Acknowledgement ingestion | A sample acknowledgement file moves delivery and store statuses; raw file kept | DDEX-9 |
| DDEX-11 | Partner profile validator and first recipient onboarding | Section 4 checklist completed with one recipient; test batches accepted | DDEX-9, a recipient agreement |
| DDEX-12 | Update and takedown messages | Golden files for both; accepted by the recipient’s test ingestion | DDEX-11 |

### Phase 6: reporting in

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| RPT-1 | `ReportFile`, `SalesLine` | Migrations; idempotent on file hash | OPS-1 |
| RPT-2 | DSR flat-file parser | A sample file imports; unmatched rows listed | RPT-1, a sample from a recipient |
| RPT-3 | Statement pull per REST partner | Daily job writes sales lines from sandbox statements | RPT-1, REST-2 |
| RPT-4 | Admin import review | Row counts, matched totals, re-run | RPT-2 or RPT-3 |
| RPT-5 | Dashboard from sales lines | Streams and revenue by month, store, territory and release | RPT-4 |

MONEY-1 onward in `docs/plan-sept.md` starts here.

### Phase 7: roles and verification

Runs alongside phases 2 to 5; none of it blocks delivery except RBAC-5 for the new endpoints. RBAC-1 to RBAC-3 come first, since everything else checks permissions through them.

| ID | Task | Acceptance | Depends on |
| --- | --- | --- | --- |
| RBAC-1 | Many roles per user | `user_roles` in place and backfilled; `users.role_id` dropped; a user with two roles holds the union of their permissions | OPS-1 |
| RBAC-2 | Permission resolver, id-only token, `GET /auth/me` | A role change applies within 60 seconds without signing in again; no `roleName` or `permissions` in the token | RBAC-1 |
| RBAC-3 | Granting rules | Tests: a user cannot assign or edit a role containing a permission they lack; nobody edits their own roles; the last holder of `ASSIGN_ROLE` and `MANAGE_ROLE` cannot be removed | RBAC-2 |
| RBAC-4 | Role CRUD and permission assignment | Client role editor works end to end; system roles protected | RBAC-2 |
| RBAC-5, RBAC-6 | New permissions and composable seeded roles | Every endpoint in this spec is guarded by a named permission; a route-table test finds no unguarded endpoint; seed is idempotent | none |
| RBAC-7 | Permission-only gating in the client | Direct navigation to a gated page without the permission shows a no-access page; CI finds no comparison against a role name in `api/src` or `client/src` | RBAC-2 |
| RBAC-8 | User and role screens for many roles | Multi-select of roles on a user; effective permissions shown with their source role; permission matrix on a role | RBAC-4, UI-8 |
| RBAC-10 | Audit log | Role, approval, delivery and takedown actions recorded with actor and before and after | OPS-1 |
| VER-1 to VER-3 | Verification requests with evidence, states and queue | A request carries evidence; a rejection can be reopened; history is visible | OPS-1, private storage for documents |
| VER-4 | Verification gates approval | Approving a release with an unverified primary artist is refused with a clear message | VER-1 |
| VER-6 | Email verification | An unverified account can draft but not submit | none |
| VER-7 | Review workspace | Checklist, reasons, players, history | UI-8, RBAC-10 |
| RBAC-9 | Workspaces | Catalogue queries scoped by workspace; backfilled from `createdById` | OPS-1; before MONEY-1 |

### Rules for implementing agents

- Claim a task in `docs/plan-sept.md` using its existing convention; add the new IDs from this spec to that file in the first PR.
- Never point a non-production environment at a live partner endpoint, and never send a `LiveMessage` from a test.
- Do not store partner credentials in the database or in the repository.
- A migration accompanies every entity change; no reliance on `synchronize`.
- Commits and pull requests follow the repository’s existing style.
- No agent attribution: never add a `Co-Authored-By` trailer or any other mark of agent authorship for Claude, Codex, Muse, Cursor, Grok or any other agent. See `AGENTS.md`.

## Open decisions

Phases 0 to 3 need none of these. Each one below blocks the task named beside it.

| # | Decision | Blocks | Default if nobody decides |
| --- | --- | --- | --- |
| 1 | Who delivers the three imported releases today, and can that distributor take bulk, API or DDEX intake? | Outreach order; possibly REST-2 | Treat as unknown and start with the LabelGrid sandbox |
| 2 | Which API partner to sign | REST-6 | Build REST-2 against the sandbox that is available first; the mapper is the only partner-specific part |
| 3 | Is a fixed monthly fee acceptable, or only a royalty share? | Partner choice | Ask every partner for commission-only terms first |
| 4 | Lens’s own UPCs and ISRCs, or the partner’s? | ID-1, ID-2 | Partner-issued codes for partner-delivered releases; apply for an ISRC registrant code before the first direct DDEX feed |
| 5 | Which regional store to onboard first for DDEX | DDEX-11 | Boomplay |
| 6 | Release lead time shown as “as soon as possible” | WIZ-29 | 7 days, in config |
| 7 | Must primary artists be verified before approval, or before submit? | VER-4 | Before approval |
| 8 | Where masters are stored | DLV-10, SEC-9 | Private blob storage on the cloud the client is already hosted on |
| 9 | Redis or Postgres-backed queue | OPS-7 | BullMQ with Redis, as already decided |
| 10 | Whether weight 500 is kept for the two exceptions or dropped entirely | UI-7 | Keep the two exceptions |
| 11 | Field borders at Peekaboo’s light gray sit under 3:1 contrast: keep, or darken to the hover gray | UI-11 | Keep the light border; hover and focus darken it |

## Sources

- Code: `lens-music` repository, read on 21 December 2026, including `docs/plan-sept.md`.
- Live site: https://music.lens.rw, public pages and the signed-in super admin view, 21 December 2026.
- DDEX: [ERN message suite](<https://kb.ddex.net/implementing-each-standard/electronic-release-notification-message-suite-(ern)>), [differences between ERN 3 and ERN 4](<https://kb.ddex.net/implementing-each-standard/electronic-release-notification-message-suite-(ern)/ern-4-explained/differences-between-ern-3-and-ern-4>), [DPID registry](https://kb.ddex.net/reference-material/dpid-registry), [how many DPIDs](https://kb.ddex.net/implementing-each-standard/best-practices-for-all-ddex-standards/guidance-on-identifiers-and-iso-codes-lists/how-many-dpids-do-i-need), [ERN overview slides](https://new.ddex.net/wp-content/uploads/2024/04/ernoverview240326.pdf).
- Stores: [Spotify provider support on ERN versions](https://providersupport.spotify.com/article/step-1-getting-startedd), [YouTube DDEX feed](https://support.google.com/youtube/answer/3503737?hl=en).
- Partners: [LabelGrid API and white-label](https://labelgrid.com/solutions/white-label-and-api/), [LabelGrid’s comparison of distribution APIs](https://labelgrid.com/compare/best-music-distribution-apis/) (a vendor’s view of its competitors), [Limbo Music API](https://limbo-www.pages.dev/api-music-distribution), [Revelator Pro](https://revelator.com/pricing/revelator-pro), [SonoSuite plans](https://sonosuite.com/en/?p=16626), [EVEARA](https://eveara.com/features/), [Horus Music services](https://www.horusmusic.global/music-services/), [TechCabal on ToneGrid](https://techcabal.com/?p=194463).
- African market: InterSpace’s articles on [Boomplay](https://interspacemusic.com/blog/?p=5274) and [Audiomack](https://interspacemusic.com/blog/?p=5275) (a distributor’s own blog), [Music In Africa on Mdundo](https://musicinafrica.net/?p=190383), [Merlin on trade associations](https://merlinnetwork.org/trade-associations).

Only the LabelGrid, Limbo Music and DDEX “how many DPIDs” pages were read in full for this spec; the other links were read as search excerpts, so check them before relying on a detail.

Design references, read in Chrome on 21 December 2026: [Peekaboo](https://peekaboo.co.rw/) (computed styles of its fields, menu and primary button), [Bonsai’s flows on Mobbin](https://mobbin.com/apps/bonsai-web-4fc6634a-9928-40be-a9f2-0cd1d88a3b5b/c155db88-462f-47d6-b10e-fef6f9a7be6c/flows) (Home and Creating an invoice), the RICA MIS inspections screenshot for status pills, and [Google Sans on Fontsource](https://fontsource.org/fonts/google-sans/about).
