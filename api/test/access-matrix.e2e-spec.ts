import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import { getMetadataStorage } from 'class-validator';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { Readable } from 'stream';
import request from 'supertest';
import { PrivateFilesService } from '../src/modules/uploads/private-files.service';
import { DataSource } from 'typeorm';
import { PUBLIC_KEY } from '../src/common/decorators/permissions.decorator';
import { AudioProbeService } from '../src/modules/tracks/audio-probe.service';
import { CloudinaryAudioUploaderService } from '../src/modules/uploads/cloudinary-audio-uploader.service';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/**
 * Who may use each endpoint that names a record, tried for real (SEC-22).
 *
 * To add an endpoint with an id in its address, add a row to `ROWS`. To add a
 * body or query field that holds an id, add a case to `FOREIGN_IDS`, or say in
 * `NOT_OWNED` why nobody owns what it names. Then run this file with
 * `UPDATE_MATRIX=1` to write `docs/security/access-matrix.md` again.
 */

const DOCUMENT = join(__dirname, '../../docs/security/access-matrix.md');

type Caller = 'owner' | 'editor' | 'viewer' | 'stranger' | 'staff';
const CALLERS: Caller[] = ['owner', 'editor', 'viewer', 'stranger', 'staff'];

/** Who gets in. Everyone else must be refused, and so is anyone signed out. */
const RULES = {
  /** Members of the workspace, and staff. */
  READ: ['owner', 'editor', 'viewer', 'staff'],
  /** Members who may edit, and staff. */
  EDIT: ['owner', 'editor', 'staff'],
  /** Members only: staff have no say in someone's workspace. */
  MEMBERS: ['owner', 'editor', 'viewer'],
  /** The people who run the workspace. */
  WORKSPACE_OWNER: ['owner'],
  /** The person it belongs to, whatever their part in a workspace. */
  SELF: ['owner'],
  /** Anyone holding the permission, which artists do not. */
  STAFF: ['staff'],
  /** The same for everyone who is signed in. */
  SHARED: ['owner', 'editor', 'viewer', 'stranger', 'staff'],
} as const satisfies Record<string, readonly Caller[]>;

/** One artist's records, by the name a row uses. */
type World = Record<
  | 'workspace' | 'member' | 'workspaceInvitation' | 'user' | 'session' | 'invitation' | 'invitationRequest' | 'role'
  | 'release' | 'otherRelease' | 'track' | 'audio' | 'lyrics' | 'contributor' | 'otherContributor' | 'membership'
  | 'manager' | 'managedContributor' | 'verification' | 'verificationFile' | 'label' | 'deal' | 'territoryDetail' | 'relatedRelease'
  | 'releaseContributor' | 'trackContributor' | 'rightsController' | 'releaseStore' | 'releaseLabel' | 'flow'
  | 'delivery' | 'partner' | 'report' | 'posting' | 'splitShare' | 'payout' | 'store' | 'genre' | 'step',
  string
>;
type Key = keyof World;

interface Row {
  route: string;
  /** The record behind each `:id`, in order. */
  ids: Key[];
  rule: keyof typeof RULES;
  body?: (world: World) => object;
  query?: string;
  /** It uses up the record, so each caller who gets in needs new ones. */
  spends?: boolean;
  /** SQL that puts the record in the state the endpoint is for. */
  given?: (world: World) => string;
  /** An answer other than 2xx that still means the caller got in, why, and its words where a refusal looks the same. */
  butAnswers?: [number, string, RegExp?];
}

const REVIEW = ({ release }: World) => `UPDATE "releases" SET "status" = 'REVIEW' WHERE "id" = '${release}'`;
const APPROVED = ({ release }: World) => `UPDATE "releases" SET "status" = 'APPROVED' WHERE "id" = '${release}'`;
const INCOMPLETE: [number, string] = [409, 'the release is not ready'];
const row = (route: string, ids: Key[], rule: Row['rule'], more: Partial<Row> = {}): Row => ({ route, ids, rule, ...more });

const ROWS: Row[] = [
  // Releases
  row('GET releases/:id', ['release'], 'READ'),
  row('PATCH releases/:id', ['release'], 'EDIT', { body: () => ({ title: 'New' }) }),
  row('PATCH releases/:id/overview', ['release'], 'EDIT', {
    body: () => ({
      title: 'New', type: 'SINGLE', productionYear: 2026, originalReleaseDate: '2027-01-01', digitalReleaseDate: '2027-01-01',
      cLine: { year: 2026, owner: 'Me' }, pLine: { year: 2026, owner: 'Me' }, parentalAdvisory: 'NOT_EXPLICIT', primaryLanguage: 'en',
    }),
  }),
  row('PATCH releases/:id/territories', ['release'], 'EDIT', { body: () => ({ territories: ['RW'] }) }),
  row('POST releases/:id/cover-art', ['release'], 'EDIT', { butAnswers: [400, 'no file was sent'] }),
  row('POST releases/:id/genres', ['release'], 'EDIT', { body: (w) => ({ genreId: w.genre, type: 'PRIMARY' }) }),
  row('GET releases/:id/genres', ['release'], 'READ'),
  row('DELETE releases/:id/genres', ['release'], 'EDIT', {
    query: 'type=PRIMARY',
    given: (w) => `INSERT INTO "release_genres" ("release_id", "genre_id", "type") VALUES ('${w.release}', '${w.genre}', 'PRIMARY') ON CONFLICT DO NOTHING`,
  }),
  row('GET releases/:id/readiness', ['release'], 'READ'),
  row('POST releases/:id/validate', ['release'], 'EDIT'),
  row('POST releases/:id/submit', ['release'], 'EDIT', { body: () => ({ rightsConfirmed: true }), butAnswers: INCOMPLETE }),
  row('GET releases/:id/history', ['release'], 'READ'),
  row('POST releases/:id/revision', ['release'], 'EDIT', {
    given: ({ release }) => `UPDATE "releases" SET "status" = 'LIVE' WHERE "id" = '${release}'`,
  }),
  row('GET releases/:id/revision', ['release'], 'READ', { butAnswers: [404, 'the release is not a change', /not a change/] }),
  row('DELETE releases/:id', ['release'], 'EDIT', { spends: true }),
  row('POST releases/:id/workspace', ['release'], 'STAFF', { body: (w) => ({ workspaceId: w.workspace }) }),
  row('GET releases/:id/stores', ['release'], 'READ'),
  row('POST releases/:id/stores', ['release'], 'EDIT', { body: (w) => ({ storeIds: [w.store] }), spends: true }),
  row('DELETE releases/:id/stores/:releaseStoreId', ['release', 'releaseStore'], 'EDIT', { spends: true }),
  // Review
  row('GET releases/:id/review', ['release'], 'STAFF', { given: REVIEW }),
  row('POST releases/:id/review/claim', ['release'], 'STAFF', { given: REVIEW }),
  row('POST releases/:id/review/release', ['release'], 'STAFF', { given: REVIEW }),
  row('POST releases/:id/approve', ['release'], 'STAFF', {
    given: REVIEW, spends: true, butAnswers: INCOMPLETE,
    body: () => ({ checklist: ['METADATA', 'AUDIO', 'ARTWORK', 'CREDITS', 'RIGHTS'] }),
  }),
  row('POST releases/:id/reject', ['release'], 'STAFF', {
    given: REVIEW, spends: true, body: () => ({ reasonCode: 'METADATA_ERROR', reviewNotes: 'The title.' }),
  }),
  // Tracks and audio
  row('GET tracks/:id', ['track'], 'READ'),
  row('PATCH tracks/:id', ['track'], 'EDIT', { body: () => ({ title: 'New' }) }),
  row('DELETE tracks/:id', ['track'], 'EDIT', { spends: true }),
  row('POST tracks/:id/validate', ['track'], 'EDIT'),
  row('GET tracks/:id/audio/sign', ['track'], 'EDIT'),
  row('GET tracks/:id/audio/:audioFileId/url', ['track', 'audio'], 'READ'),
  row('POST tracks/:id/audio/register', ['track'], 'EDIT', {
    body: () => ({ secureUrl: 'https://example.com/a.wav', publicId: 'x', bytes: 1, originalName: 'a.wav' }),
    butAnswers: [400, 'the file is not one we signed for'],
  }),
  row('POST tracks/:id/audio', ['track'], 'EDIT', { butAnswers: [400, 'no file was sent'] }),
  row('DELETE tracks/:id/audio/:audioFileId', ['track', 'audio'], 'EDIT', { spends: true }),
  row('GET releases/:releaseId/audio/sign', ['release'], 'EDIT'),
  row('POST releases/:releaseId/tracks/bulk', ['release'], 'EDIT', {
    body: () => ({ files: [{ secureUrl: 'https://example.com/a.wav', publicId: 'x', bytes: 1, originalFilename: 'a.wav' }] }),
    butAnswers: [400, 'the file is not one we signed for'],
  }),
  // Lyrics
  row('GET lyrics/:id', ['lyrics'], 'READ'),
  row('PATCH lyrics/:id', ['lyrics'], 'EDIT', { body: () => ({ content: [{ time: 1, text: 'La' }] }) }),
  row('DELETE lyrics/:id', ['lyrics'], 'EDIT', { spends: true }),
  // Credits and rights
  row('PATCH release-contributors/:id', ['releaseContributor'], 'EDIT', { body: () => ({ sequenceNumber: 2 }) }),
  row('DELETE release-contributors/:id', ['releaseContributor'], 'EDIT', { spends: true }),
  row('PATCH track-contributors/:id', ['trackContributor'], 'EDIT', { body: () => ({ sequenceNumber: 2 }) }),
  row('DELETE track-contributors/:id', ['trackContributor'], 'EDIT', { spends: true }),
  row('GET tracks/:trackId/rights-controllers', ['track'], 'READ'),
  row('POST tracks/:trackId/rights-controllers', ['track'], 'EDIT', {
    body: () => ({ controllerName: 'Me', rightType: 'MECHANICAL_RIGHT', territories: ['KE'] }),
  }),
  row('PATCH tracks/:trackId/rights-controllers/:trcId', ['track', 'rightsController'], 'EDIT', { body: () => ({ controllerName: 'New' }) }),
  row('DELETE tracks/:trackId/rights-controllers/:trcId', ['track', 'rightsController'], 'EDIT', { spends: true }),
  // Parts of a release
  row('GET releases/:releaseId/labels', ['release'], 'READ'),
  row('POST releases/:releaseId/labels', ['release'], 'EDIT', { body: (w) => ({ labelId: w.label, type: 'SECONDARY' }), spends: true }),
  row('PATCH releases/:releaseId/labels/:releaseLabelId', ['release', 'releaseLabel'], 'EDIT', { body: () => ({ ownership: 'Owned' }) }),
  row('DELETE releases/:releaseId/labels/:releaseLabelId', ['release', 'releaseLabel'], 'EDIT', { butAnswers: [400, 'a primary label stays'] }),
  row('GET releases/:releaseId/deals', ['release'], 'READ'),
  row('POST releases/:releaseId/deals', ['release'], 'STAFF', {
    body: () => ({ commercialModelType: 'FREE', useType: 'ON_DEMAND_STREAM', territories: ['RW'], startDate: '2027-01-01' }),
  }),
  row('PATCH releases/:releaseId/deals/:dealId', ['release', 'deal'], 'STAFF', { body: () => ({ isActive: false }) }),
  row('DELETE releases/:releaseId/deals/:dealId', ['release', 'deal'], 'STAFF', { spends: true }),
  row('GET releases/:releaseId/territory-details', ['release'], 'READ'),
  row('POST releases/:releaseId/territory-details', ['release'], 'EDIT', { body: () => ({ territory: 'KE', title: 'K' }), spends: true }),
  row('PATCH releases/:releaseId/territory-details/:id', ['release', 'territoryDetail'], 'EDIT', { body: () => ({ title: 'New' }) }),
  row('DELETE releases/:releaseId/territory-details/:id', ['release', 'territoryDetail'], 'EDIT', { spends: true }),
  row('GET releases/:releaseId/related-releases', ['release'], 'READ'),
  row('POST releases/:releaseId/related-releases', ['release'], 'EDIT', { body: () => ({ relationType: 'REPLACES', externalId: 'X2' }) }),
  row('PATCH releases/:releaseId/related-releases/:id', ['release', 'relatedRelease'], 'EDIT', { body: () => ({ relationType: 'IS_REMASTER_OF' }) }),
  row('DELETE releases/:releaseId/related-releases/:id', ['release', 'relatedRelease'], 'EDIT', { spends: true }),
  row('PATCH release-navigation-flows/:id/complete', ['flow'], 'EDIT', { body: () => ({ isCompleted: true }) }),
  // Contributors
  row('GET contributors/:id', ['contributor'], 'READ'),
  row('PATCH contributors/:id', ['contributor'], 'EDIT', { body: () => ({ country: 'KE' }) }),
  row('DELETE contributors/:id', ['contributor'], 'EDIT', { spends: true }),
  row('GET contributors/:id/verification-requests', ['contributor'], 'EDIT'),
  row('POST contributors/:id/request-verification', ['otherContributor'], 'EDIT', { body: () => ({ links: ['https://example.com/a'] }), spends: true }),
  row('GET contributors/:id/managers', ['managedContributor'], 'STAFF'),
  row('POST contributors/:id/managers', ['contributor'], 'STAFF', { body: (w) => ({ userId: w.user }), spends: true }),
  row('DELETE contributors/:id/managers/:userId', ['managedContributor', 'manager'], 'STAFF', { spends: true }),
  row('DELETE contributor-memberships/:id', ['membership'], 'EDIT', { spends: true }),
  row('GET verification-requests/:id', ['verification'], 'STAFF'),
  row('GET verification-requests/:id/files/:fileId', ['verification', 'verificationFile'], 'EDIT'),
  row('POST verification-requests/:id/claim', ['verification'], 'STAFF', { spends: true }),
  row('POST verification-requests/:id/release', ['verification'], 'STAFF'),
  row('POST verification-requests/:id/decision', ['verification'], 'STAFF', {
    body: () => ({ decision: 'REJECTED', reasonCode: 'NOT_THE_ARTIST' }), spends: true,
  }),
  // Labels
  row('GET labels/:id', ['label'], 'READ'),
  row('PATCH labels/:id', ['label'], 'EDIT', { body: () => ({ country: 'KE' }) }),
  row('DELETE labels/:id', ['label'], 'EDIT', { spends: true }),
  // Workspaces
  row('GET workspaces/:id', ['workspace'], 'MEMBERS'),
  row('PATCH workspaces/:id', ['workspace'], 'WORKSPACE_OWNER', { body: () => ({ name: 'Matrix records' }) }),
  row('GET workspaces/:id/members', ['workspace'], 'MEMBERS'),
  row('POST workspaces/:id/members', ['workspace'], 'WORKSPACE_OWNER', { body: () => ({ email: 'matrix-new@example.com', role: 'VIEWER' }) }),
  row('PATCH workspaces/:id/members/:userId', ['workspace', 'member'], 'WORKSPACE_OWNER', { body: () => ({ role: 'VIEWER' }) }),
  row('DELETE workspaces/:id/members/:userId', ['workspace', 'member'], 'WORKSPACE_OWNER', { spends: true }),
  row('DELETE workspaces/:id/invitations/:invitationId', ['workspace', 'workspaceInvitation'], 'WORKSPACE_OWNER', { spends: true }),
  row('GET workspaces/:id/roster', ['workspace'], 'MEMBERS'),
  // Delivery
  row('GET deliveries/:id', ['delivery'], 'STAFF'),
  row('POST deliveries/:id/retry', ['delivery'], 'STAFF', { spends: true }),
  row('POST deliveries/:id/cancel', ['delivery'], 'STAFF', { spends: true, butAnswers: [409, 'it has already failed'] }),
  row('POST deliveries/:id/mark-sent', ['delivery'], 'STAFF', { spends: true, butAnswers: [409, 'it has no package'] }),
  row('POST deliveries/:id/status', ['delivery'], 'STAFF', { body: () => ({ status: 'LIVE' }), spends: true, butAnswers: [409, 'it was never sent'] }),
  row('GET deliveries/:id/package', ['delivery'], 'STAFF', { butAnswers: [404, 'it has no package', /has no package/] }),
  row('GET releases/:releaseId/delivery', ['release'], 'READ'),
  row('GET releases/:releaseId/delivery/blockers', ['release'], 'STAFF'),
  row('POST releases/:releaseId/deliver', ['release'], 'STAFF', { given: APPROVED, spends: true }),
  row('POST releases/:releaseId/takedown-request', ['release'], 'EDIT', {
    given: ({ release }) => `UPDATE "releases" SET "status" = 'LIVE' WHERE "id" = '${release}'`,
    body: () => ({ reason: 'No longer wanted' }), spends: true,
  }),
  row('POST releases/:releaseId/takedown-request/approve', ['release'], 'STAFF', { spends: true, butAnswers: [409, 'no takedown was asked for'] }),
  row('POST releases/:releaseId/takedown-request/decline', ['release'], 'STAFF', { spends: true, butAnswers: [409, 'no takedown was asked for'] }),
  row('PATCH delivery-partners/:id', ['partner'], 'STAFF', { body: () => ({ name: 'Manual' }) }),
  row('GET tracks/:trackId/splits', ['track'], 'WORKSPACE_OWNER'),
  row('POST tracks/:trackId/splits', ['track'], 'WORKSPACE_OWNER', {
    spends: true,
    body: () => ({ effectiveFrom: '2027-01-01', ownerBasisPoints: 5000, shares: [{ email: 'matrix-payee@example.com', basisPoints: 5000 }] }),
  }),
  row('DELETE tracks/:trackId/splits/waiting', ['track'], 'WORKSPACE_OWNER', { spends: true }),
  row('POST splits/:shareId/answer', ['splitShare'], 'SELF', { spends: true, body: () => ({ accept: true }) }),
  row('GET workspaces/:id/payouts', ['workspace'], 'WORKSPACE_OWNER'),
  row('POST workspaces/:id/payouts', ['workspace'], 'WORKSPACE_OWNER', {
    body: () => ({ currency: 'USD', amountMinor: '1', code: '000000' }), butAnswers: [409, 'payouts are off in this test', /not open yet/],
  }),
  row('POST workspaces/:id/payouts/:payoutId/cancel', ['workspace', 'payout'], 'WORKSPACE_OWNER', { spends: true }),
  row('POST payouts/:id/approve', ['payout'], 'STAFF', { body: () => ({ code: '000000' }), butAnswers: [409, 'payouts are off in this test', /not open yet/] }),
  row('POST payouts/:id/decline', ['payout'], 'STAFF', { spends: true, body: () => ({ reason: 'No' }) }),
  row('POST payouts/:id/paid', ['payout'], 'STAFF', {
    spends: true, body: () => ({ reference: 'B-1' }), given: ({ payout }) => `UPDATE "payouts" SET "status" = 'APPROVED' WHERE "id" = '${payout}'`,
  }),
  row('POST payouts/:id/fail', ['payout'], 'STAFF', {
    spends: true, body: () => ({ reason: 'No' }), given: ({ payout }) => `UPDATE "payouts" SET "status" = 'APPROVED' WHERE "id" = '${payout}'`,
  }),
  row('GET workspaces/:id/earnings', ['workspace'], 'WORKSPACE_OWNER'),
  row('GET workspaces/:id/earnings/history', ['workspace'], 'WORKSPACE_OWNER'),
  row('GET reports/:id', ['report'], 'STAFF'),
  row('GET reports/:id/unmatched', ['report'], 'STAFF'),
  row('GET reports/:id/unmatched.csv', ['report'], 'STAFF'),
  row('POST reports/:id/run', ['report'], 'STAFF'),
  row('POST reports/:id/post', ['report'], 'STAFF', { butAnswers: [409, 'the report has no lines', /already in the accounts/] }),
  row('POST reports/:id/postings/:transactionId/undo', ['report', 'posting'], 'STAFF', { spends: true }),
  row('PUT stores/:storeId/route', ['store'], 'STAFF', { body: (w) => ({ partnerId: w.partner }) }),
  row('GET stores/:id', ['store'], 'SHARED'),
  row('PATCH stores/:id', ['store'], 'STAFF', { body: () => ({ isActive: true }) }),
  // People and roles
  row('GET users/:id', ['user'], 'STAFF'),
  row('PUT users/:id/roles', ['member'], 'STAFF', { body: (w) => ({ roleIds: [w.role] }) }),
  row('PATCH users/:id/status', ['member'], 'STAFF', { body: () => ({ status: 'ACTIVE' }) }),
  row('DELETE users/:id/mfa', ['user'], 'STAFF', { butAnswers: [409, 'they do not use it'] }),
  row('DELETE auth/sessions/:id', ['session'], 'SELF', { spends: true }),
  row('POST auth/invitations/:id/revoke', ['invitation'], 'STAFF', { spends: true }),
  row('POST auth/invitations/:id/approve', ['invitationRequest'], 'STAFF', { spends: true }),
  row('GET roles/:id', ['role'], 'STAFF'),
  row('PATCH roles/:id', ['role'], 'STAFF', { body: () => ({ description: 'Matrix' }) }),
  row('PUT roles/:id/permissions', ['role'], 'STAFF', { body: () => ({ permissions: ['READ_GENRE'] }) }),
  row('DELETE roles/:id', ['role'], 'STAFF', { spends: true }),
];

/**
 * An artist changes something of their own and names a record of somebody
 * else. `mine` is their world and `theirs` the other one.
 */
interface ForeignId {
  /** Route and field, as `NOT_OWNED` spells them. */
  field: string;
  ids?: Key[];
  body?: (mine: World, theirs: World) => object;
  query?: (theirs: World) => string;
  /** The answer, where it is not 403 or 404. */
  refusal?: number;
}

const FOREIGN_IDS: ForeignId[] = [
  { field: 'POST releases mainArtistId', body: (_, theirs) => ({ mainArtistId: theirs.contributor }) },
  { field: 'PATCH releases/:id mainArtistIds', ids: ['release'], body: (_, theirs) => ({ mainArtistIds: [theirs.contributor] }) },
  { field: 'PATCH releases/:id primaryLabelId', ids: ['release'], body: (_, theirs) => ({ primaryLabelId: theirs.label }) },
  { field: 'POST releases/:releaseId/labels labelId', ids: ['release'], body: (_, theirs) => ({ labelId: theirs.label }) },
  { field: 'POST releases/:releaseId/related-releases relatedReleaseId', ids: ['release'], body: (_, theirs) => ({ relatedReleaseId: theirs.release, relationType: 'REPLACES' }) },
  { field: 'PATCH releases/:releaseId/related-releases/:id relatedReleaseId', ids: ['release', 'relatedRelease'], body: (_, theirs) => ({ relatedReleaseId: theirs.release }) },
  { field: 'PATCH workspaces/:id defaultLabelId', ids: ['workspace'], body: (_, theirs) => ({ defaultLabelId: theirs.label }) },
  { field: 'POST lyrics trackId', body: (_, theirs) => ({ trackId: theirs.track, content: [{ time: 1, text: 'La' }] }) },
  { field: 'POST release-navigation-flows releaseId', body: (mine, theirs) => ({ releaseId: theirs.release, staticReleaseNavigationId: mine.step }) },
  { field: 'POST contributors parentContributorId', body: (_, theirs) => ({ displayName: 'Mine', type: 'INDIVIDUAL', parentContributorId: theirs.contributor }) },
  { field: 'POST contributor-memberships parentContributorId', body: (mine, theirs) => ({ parentContributorId: theirs.contributor, memberContributorId: mine.contributor }) },
  { field: 'POST contributor-memberships memberContributorId', body: (mine, theirs) => ({ parentContributorId: mine.contributor, memberContributorId: theirs.contributor }) },
  { field: 'POST tracks releaseId', body: (_, theirs) => ({ title: 'Mine', releaseId: theirs.release }) },
  { field: 'PATCH tracks/reorder releaseId', body: (mine, theirs) => ({ releaseId: theirs.release, trackIds: [mine.track] }) },
  { field: 'PATCH tracks/reorder trackIds', body: (mine, theirs) => ({ releaseId: mine.release, trackIds: [theirs.track] }), refusal: 400 },
  { field: 'POST track-contributors/bulk trackId', body: (mine, theirs) => ({ trackId: theirs.track, contributorId: mine.contributor, roles: ['VOCALIST'] }) },
  { field: 'POST track-contributors/bulk contributorId', body: (mine, theirs) => ({ trackId: mine.track, contributorId: theirs.contributor, roles: ['VOCALIST'] }) },
  { field: 'POST track-contributors trackId', body: (mine, theirs) => ({ trackId: theirs.track, contributorId: mine.contributor, role: 'VOCALIST' }) },
  { field: 'POST track-contributors contributorId', body: (mine, theirs) => ({ trackId: mine.track, contributorId: theirs.contributor, role: 'VOCALIST' }) },
  { field: 'POST release-contributors/bulk releaseId', body: (mine, theirs) => ({ releaseId: theirs.release, contributorId: mine.contributor, roles: ['VOCALIST'] }) },
  { field: 'POST release-contributors/bulk contributorId', body: (mine, theirs) => ({ releaseId: mine.release, contributorId: theirs.contributor, roles: ['VOCALIST'] }) },
  { field: 'POST release-contributors releaseId', body: (mine, theirs) => ({ releaseId: theirs.release, contributorId: mine.contributor, role: 'VOCALIST' }) },
  { field: 'POST release-contributors contributorId', body: (mine, theirs) => ({ releaseId: mine.release, contributorId: theirs.contributor, role: 'VOCALIST' }) },
  ...(['contributorId', 'labelId'] as const).flatMap((name) => {
    const record: Key = name === 'labelId' ? 'label' : 'contributor';
    const rest = { controllerName: 'Mine', rightType: 'MECHANICAL_RIGHT', territories: ['UG'] };
    return [
      { field: `POST tracks/:trackId/rights-controllers ${name}`, ids: ['track'] as Key[], body: (_: World, theirs: World) => ({ ...rest, [name]: theirs[record] }) },
      { field: `PATCH tracks/:trackId/rights-controllers/:trcId ${name}`, ids: ['track', 'rightsController'] as Key[], body: (_: World, theirs: World) => ({ [name]: theirs[record] }) },
    ];
  }),
  // Lists narrowed to somebody else's record: refused, or empty.
  { field: 'GET releases ?createdById', query: (theirs) => `createdById=${theirs.user}` },
  { field: 'GET releases ?artistId', query: (theirs) => `artistId=${theirs.contributor}` },
  { field: 'GET lyrics ?trackId', query: (theirs) => `trackId=${theirs.track}` },
  { field: 'GET tracks ?releaseId', query: (theirs) => `releaseId=${theirs.release}` },
  { field: 'GET release-navigation-flows ?releaseId', query: (theirs) => `releaseId=${theirs.release}` },
  { field: 'GET contributor-memberships ?parentContributorId', query: (theirs) => `parentContributorId=${theirs.contributor}` },
  { field: 'GET contributor-memberships ?memberContributorId', query: (theirs) => `memberContributorId=${theirs.otherContributor}` },
  { field: 'GET dashboard/summary ?artistId', query: (theirs) => `artistId=${theirs.contributor}` },
  { field: 'GET release-contributors ?releaseId', query: (theirs) => `releaseId=${theirs.release}` },
  { field: 'GET track-contributors ?trackId', query: (theirs) => `trackId=${theirs.track}` },
];

const STAFF_ONLY = 'only staff may call it, and they reach every record';
const PUBLIC_LIST = 'the list is the same for everyone';
const NOT_OWNED: Record<string, string> = {
  'PATCH releases/:id primaryGenreId': PUBLIC_LIST,
  'PATCH releases/:id secondaryGenreId': PUBLIC_LIST,
  'PATCH releases/:id storeIds': PUBLIC_LIST,
  'POST releases/:id/genres genreId': PUBLIC_LIST,
  'POST releases/:id/stores storeIds': PUBLIC_LIST,
  'GET genres ?parentId': PUBLIC_LIST,
  'POST release-navigation-flows staticReleaseNavigationId': PUBLIC_LIST,
  'POST tracks/:id/audio/register publicId': 'the name of a stored file; `upload-limits` tests that only one we signed for is taken',
  'POST releases/:id/workspace workspaceId': STAFF_ONLY,
  'POST releases/:releaseId/deals storeId': STAFF_ONLY,
  'PATCH releases/:releaseId/deals/:dealId storeId': STAFF_ONLY,
  'GET deliveries ?partnerId': STAFF_ONLY,
  'GET deliveries ?releaseId': STAFF_ONLY,
  'POST deliveries/:id/status storeId': STAFF_ONLY,
  'PUT stores/:storeId/route partnerId': STAFF_ONLY,
  'POST reports partnerId': STAFF_ONLY,
  'POST genres parentId': STAFF_ONLY,
  'GET audit-logs ?actorId': STAFF_ONLY,
  'GET audit-logs ?entityId': STAFF_ONLY,
  'POST contributors/:id/managers userId': STAFF_ONLY,
  'POST auth/invitations roleIds': '`rbac` tests that nobody grants what they do not hold',
  'PUT users/:id/roles roleIds': '`rbac` tests that nobody grants what they do not hold',
  'POST releases/:releaseId/related-releases externalId': 'an identifier from outside Lens Music',
  'PATCH releases/:releaseId/related-releases/:id externalId': 'an identifier from outside Lens Music',
  'POST labels ddexPartyId': 'an identifier from outside Lens Music',
  'PATCH labels/:id ddexPartyId': 'an identifier from outside Lens Music',
};

interface Registered {
  route: string;
  /** Names of the body and query fields that hold ids. */
  idFields: string[];
  isOpen: boolean;
}

describe('Access matrix (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let registered: Registered[];
  let people: Record<Caller, { id: string; token: string }>;
  let workspaces: { mine: string; strangers: string };
  /** Somebody to change, who calls nothing themselves. */
  let member: string;
  const details = new Map<string, string[]>();
  let count = 0;

  const http = () => request(app.getHttpServer());
  const sql = async <T = { id: string }>(text: string, values: unknown[] = []): Promise<T[]> => dataSource.query(text, values);
  const one = async (text: string, values: unknown[] = []): Promise<string> => (await sql(text, values))[0].id;

  const call = (route: string, ids: string[], options: { token?: string; workspace?: string; body?: object } = {}) => {
    const [method, pattern] = route.split(' ');
    const left = [...ids];
    const path = `/api/${pattern.replace(/:\w+/g, () => left.shift() as string)}`;
    const verb = method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
    const pending = http()[verb](path);
    if (options.token) pending.set(bearer(options.token));
    if (options.workspace) pending.set('X-Workspace-Id', options.workspace);
    return options.body ? pending.send(options.body) : pending;
  };

  /** Private details of other accounts in an answer. The accounts pages are where staff read them. */
  const othersDetails = (route: string, caller: Caller, text: string): string[] =>
    caller === 'staff' && /^\w+ users/.test(route)
      ? []
      : [
          ...[...details].flatMap(([id, values]) => (id === people[caller].id ? [] : values.filter((value) => text.includes(value)))),
          ...['"password"', '"mustChangePassword"', '"emailVerifiedAt"', '"mfaDueAt"', '"tokenHash"', '"token"'].filter(
            (key) => !/^\w+ auth\/me/.test(route) && text.includes(key),
          ),
        ];

  /** A full set of records belonging to one artist, made the way the site makes them. */
  const build = async (who: { id: string; token: string }, workspace: string): Promise<World> => {
    const n = (count += 1);
    const make = async (route: string, ids: string[], body: object, token = who.token): Promise<{ id: string }> => {
      const answer = await call(route, ids, { token, workspace: token === who.token ? workspace : undefined, body });
      if (answer.status >= 300) throw new Error(`${route}: ${answer.status} ${JSON.stringify(answer.body)}`);
      return Array.isArray(answer.body.data) ? answer.body.data[0] : answer.body.data;
    };
    const staff = people.staff.token;
    await sql(
      `INSERT INTO "workspace_members" ("workspace_id", "user_id", "role") SELECT $1, $2, 'EDITOR'
       WHERE NOT EXISTS (SELECT 1 FROM "workspace_members" WHERE "workspace_id" = $1 AND "user_id" = $2)`,
      [workspace, member],
    );
    const contributorNamed = (name: string) =>
      make('POST contributors', [], { name: `${name} ${n}`, displayName: `${name} ${n}`, type: 'GROUP', country: 'RW' });
    const [contributor, otherContributor, managedContributor, askingContributor] = [
      await contributorNamed('First'), await contributorNamed('Second'), await contributorNamed('Third'), await contributorNamed('Fourth'),
    ];
    const label = await make('POST labels', [], { name: `Label ${n}` });
    const secondLabel = await make('POST labels', [], { name: `Second label ${n}` });
    const release = await make('POST releases', [], {});
    const otherRelease = await make('POST releases', [], {});
    const track = await make('POST tracks', [], { title: `Song ${n}`, releaseId: release.id });
    const [store, spareStore] = await sql(`SELECT "id" FROM "stores" ORDER BY "sort_order" LIMIT 2`);
    const verification = await one(`INSERT INTO "contributor_verification_requests" ("contributor_id", "requested_by_id") VALUES ($1, $2) RETURNING "id"`, [askingContributor.id, who.id]);
    const partner = await one(`SELECT "id" FROM "delivery_partners" LIMIT 1`);
    const step = await one(
      `INSERT INTO "static_release_navigation" ("step_name", "step_order", "tab_name", "tab_order") VALUES ($1, 1, $1, 1) RETURNING "id"`,
      [`Step ${n}`],
    );
    await sql(`DELETE FROM "release_stores" WHERE "release_id" = $1`, [release.id]);

    const report = await one(
      `INSERT INTO "report_files" ("partner_id", "name", "sha256", "size_bytes", "storage_key", "status") VALUES ($1, 'r.tsv', $2, 1, 'none', 'IMPORTED') RETURNING "id"`,
      [partner, String(n).padStart(64, '0')],
    );

    const sheet = await one(`INSERT INTO "split_sheets" ("track_id", "effective_from") VALUES ($1, '2027-01-01') RETURNING "id"`, [track.id]);

    await sql(`DELETE FROM "payouts" WHERE "workspace_id" = $1`, [workspace]);

    return {
      report,
      payout: await one(
        `INSERT INTO "payouts" ("workspace_id", "currency", "amount_minor", "paid_currency", "provider", "requested_by_id")
         VALUES ($1, 'USD', 1, 'USD', 'manual', $2) RETURNING "id"`,
        [workspace, who.id],
      ),
      splitShare: await one(
        `INSERT INTO "split_shares" ("sheet_id", "email", "basis_points") SELECT $1, "email", 10000 FROM "user" WHERE "id" = $2 RETURNING "id"`,
        [sheet, who.id],
      ),
      posting: await one(`INSERT INTO "ledger_transactions" ("kind", "report_file_id") VALUES ('SALES', $1) RETURNING "id"`, [report]),
      workspace, member, user: who.id, store: spareStore.id, partner, step,
      release: release.id, otherRelease: otherRelease.id, track: track.id,
      contributor: contributor.id, otherContributor: otherContributor.id, managedContributor: managedContributor.id,
      label: secondLabel.id,
      genre: await one(`INSERT INTO "genres" ("name") VALUES ($1) RETURNING "id"`, [`Genre ${n}`]),
      workspaceInvitation: (
        await sql(
          `INSERT INTO "workspace_invitations" ("workspace_id", "email", "role") VALUES ($1, $2, 'VIEWER') RETURNING "id"`,
          [workspace, `matrix-guest-${n}@example.com`],
        )
      )[0].id,
      session: await one(
        `INSERT INTO "sessions" ("user_id", "token_hash", "last_used_at", "expires_at")
         VALUES ($1, repeat('0', 64), now(), now() + interval '1 day') RETURNING "id"`,
        [who.id],
      ),
      invitation: await one(`INSERT INTO "user_invitations" ("email", "status") VALUES ($1, 'PENDING') RETURNING "id"`, [`matrix-a${n}@example.com`]),
      invitationRequest: await one(`INSERT INTO "user_invitations" ("email", "status") VALUES ($1, 'REQUESTED') RETURNING "id"`, [`matrix-b${n}@example.com`]),
      role: await one(`INSERT INTO "roles" ("name") VALUES ($1) RETURNING "id"`, [`MATRIX_${n}`]),
      audio: await one(
        `INSERT INTO "audio_files" ("track_id", "file_type", "storage_path", "is_primary")
         VALUES ($1, 'WAV', 'https://res.cloudinary.com/test/video/authenticated/s--AbCd1234--/v1/matrix/' || $2 || '.wav', true) RETURNING "id"`,
        [track.id, String(n)],
      ),
      lyrics: (await make('POST lyrics', [], { trackId: track.id, content: [{ time: 1, text: 'La' }] })).id,
      membership: (await make('POST contributor-memberships', [], { parentContributorId: contributor.id, memberContributorId: otherContributor.id })).id,
      manager: (await sql(`INSERT INTO "contributor_managers" ("contributor_id", "user_id") VALUES ($1, $2) RETURNING "user_id" AS "id"`, [managedContributor.id, member]))[0].id,
      verification,
      verificationFile: await one(
        `INSERT INTO "verification_files" ("request_id", "workspace_id", "name", "type", "size_bytes", "storage_key")
         VALUES ($1, $2, 'id.pdf', 'application/pdf', 5, 'verification/x') RETURNING "id"`,
        [verification, workspace],
      ),
      deal: (await make('POST releases/:releaseId/deals', [release.id], { commercialModelType: 'SUBSCRIPTION', useType: 'ON_DEMAND_STREAM', territories: ['RW'], startDate: '2027-01-01' }, staff)).id,
      territoryDetail: (await make('POST releases/:releaseId/territory-details', [release.id], { territory: 'RW', title: 'R' })).id,
      relatedRelease: (await make('POST releases/:releaseId/related-releases', [release.id], { relatedReleaseId: otherRelease.id, relationType: 'IS_EQUIVALENT_TO' })).id,
      releaseContributor: (await make('POST release-contributors', [], { releaseId: release.id, contributorId: contributor.id, role: 'PRIMARY_ARTIST' })).id,
      trackContributor: (await make('POST track-contributors', [], { trackId: track.id, contributorId: contributor.id, role: 'PRIMARY_ARTIST' })).id,
      rightsController: (await make('POST tracks/:trackId/rights-controllers', [track.id], { controllerName: 'Me', rightType: 'MAKING_AVAILABLE_RIGHT', territories: ['RW'] })).id,
      releaseStore: await one(`INSERT INTO "release_stores" ("release_id", "store_id") VALUES ($1, $2) RETURNING "id"`, [release.id, store.id]),
      releaseLabel: (await make('POST releases/:releaseId/labels', [release.id], { labelId: label.id, type: 'PRIMARY' })).id,
      flow: await one(`INSERT INTO "release_navigation_flows" ("release_id", "static_release_navigation_id") VALUES ($1, $2) RETURNING "id"`, [release.id, step]),
      delivery: await one(
        `INSERT INTO "deliveries" ("release_id", "partner_id", "type", "status", "idempotency_key", "store_ids")
         VALUES ($1, $2, 'INSERT', 'FAILED', md5($3) || md5($3), ARRAY[$4]::uuid[]) RETURNING "id"`,
        [release.id, partner, String(n), store.id],
      ),
    };
  };
  const buildMine = () => build(people.owner, workspaces.mine);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(CloudinaryAudioUploaderService.prototype, 'removeAudio').mockResolvedValue(undefined);
    jest.spyOn(PrivateFilesService.prototype, 'open').mockImplementation(async () => ({ stream: Readable.from(['%PDF-']), sizeBytes: 5 }));
    jest.spyOn(AudioProbeService.prototype, 'probe').mockResolvedValue(undefined);
    for (const seed of [seedPermissions, seedUsers, seedRoles, seedStores, seedDeliveryRoutes]) await seed(dataSource);
    people = {
      owner: await registerUser(app, 'matrix-owner@example.com'),
      editor: await registerUser(app, 'matrix-editor@example.com'),
      viewer: await registerUser(app, 'matrix-viewer@example.com'),
      stranger: await registerUser(app, 'matrix-stranger@example.com'),
      staff: await registerUser(app, 'matrix-staff@example.com', ['SUPER_ADMIN']),
    };
    const shared = await call('POST workspaces', [], { token: people.owner.token, body: { name: 'Matrix records', type: 'LABEL' } }).expect(201);
    member = (await registerUser(app, 'matrix-member@example.com')).id;
    for (const [email, role] of [['matrix-editor@example.com', 'EDITOR'], ['matrix-viewer@example.com', 'VIEWER']]) {
      await call('POST workspaces/:id/members', [shared.body.data.id], { token: people.owner.token, body: { email, role } }).expect(201);
    }
    // Recognisable details, to find any account that is sent along whole.
    for (const [index, { id }] of [...Object.values(people), { id: member }].entries()) {
      details.set(id, [`+25078800000${index}`, `197${index}-02-03`]);
      await sql(`UPDATE "user" SET "phone_number" = $2, "date_of_birth" = $3, "gender" = 'F' WHERE "id" = $1`, [id, ...(details.get(id) as string[])]);
    }
    const own = await call('GET workspaces', [], { token: people.stranger.token }).expect(200);
    workspaces = { mine: shared.body.data.id, strangers: own.body.data[0].id };

    const reflector = app.get(Reflector);
    registered = [...app.get(ModulesContainer).values()]
      .flatMap((module) => [...module.controllers.values()])
      .flatMap(({ instance, metatype }) => {
        if (!instance || !metatype) return [];
        const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
        return new MetadataScanner().getAllMethodNames(prototype).flatMap((name) => {
          const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, prototype[name]);
          if (method === undefined) return [];
          const path = [Reflect.getMetadata(PATH_METADATA, metatype), Reflect.getMetadata(PATH_METADATA, prototype[name])]
            .filter((part) => part && part !== '/')
            .join('/');
          const args: Record<string, { index: number; data?: string }> = Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, name) ?? {};
          const types: unknown[] = Reflect.getMetadata('design:paramtypes', prototype, name) ?? [];
          const fields = Object.entries(args).flatMap(([key, { index, data }]) => {
            const kind = Number(key.split(':')[0]);
            if (kind !== RouteParamtypes.BODY && kind !== RouteParamtypes.QUERY) return [];
            const sign = kind === RouteParamtypes.QUERY ? '?' : '';
            if (typeof data === 'string') return [sign + data];
            const type = types[index];
            if (typeof type !== 'function') return [];
            return getMetadataStorage()
              .getTargetValidationMetadatas(type, '', false, false)
              .map((rule) => sign + rule.propertyName);
          });
          return [{
            route: `${RequestMethod[method]} ${path}`,
            idFields: [...new Set(fields)].filter((field) => /Ids?$/.test(field)),
            isOpen: Boolean(reflector.getAllAndOverride(PUBLIC_KEY, [prototype[name], metatype])),
          }];
        });
      });
  });
  afterAll(async () => {
    // Other files share this database, and some of them count what is in it.
    if (workspaces) {
      await sql(`DELETE FROM "split_sheets"`);
      await sql(`DELETE FROM "releases" WHERE "workspace_id" = ANY($1::uuid[])`, [[workspaces.mine, workspaces.strangers]]);
      await sql(`DELETE FROM "contributors" WHERE "workspace_id" = ANY($1::uuid[])`, [[workspaces.mine, workspaces.strangers]]);
      await sql(`DELETE FROM "user_invitations" WHERE "email" LIKE 'matrix-%'`);
      await sql(`DELETE FROM "genres" WHERE "name" LIKE 'Genre %'`);
    }
    await app?.close();
  });

  it('has a row for every endpoint with an id in its address, and no other', () => {
    expect(ROWS.map(({ route }) => route).sort()).toEqual(
      registered.map(({ route }) => route).filter((route) => route.includes(':')).sort(),
    );
  });

  it('has a case for every field that holds an id', () => {
    const known = [...FOREIGN_IDS.map(({ field }) => field), ...Object.keys(NOT_OWNED)].sort();
    expect(known).toEqual(registered.flatMap(({ route, idFields }) => idFields.map((field) => `${route} ${field}`)).sort());
  });

  describe('each endpoint, by who calls it', () => {
    let world: World;
    beforeAll(async () => {
      world = await buildMine();
    });

    it.each(ROWS.map((item) => [item.route, item] as const))('%s', async (_route, item) => {
      const isIn = (caller: Caller) => (RULES[item.rule] as readonly Caller[]).includes(caller);
      const send = (target: World, caller?: Caller, workspace?: string) =>
        call(item.query ? `${item.route}?${item.query}` : item.route, item.ids.map((key) => target[key]), {
          token: caller && people[caller].token, workspace, body: item.body?.(target),
        });
      if (item.given) await sql(item.given(world));

      // Those who must be refused go first, while the record is still there.
      expect({ caller: 'signed out', status: (await send(world)).status }).toEqual({ caller: 'signed out', status: 401 });
      for (const caller of CALLERS.filter((name) => !isIn(name))) {
        // Naming the workspace of the record must not open it either.
        for (const workspace of [undefined, workspaces.mine]) {
          const { status } = await send(world, caller, workspace);
          expect({ caller, status, isRefused: [403, 404].includes(status) }).toEqual({ caller, status, isRefused: true });
        }
      }

      for (const caller of CALLERS.filter(isIn)) {
        const workspace = caller === 'staff' || caller === 'stranger' ? undefined : workspaces.mine;
        const { status, body, text } = await send(world, caller, workspace);
        const [other, , words] = item.butAnswers ?? [];
        const gotIn = status < 300 || (status === other && (!words || words.test(body.message)));
        expect({ caller, status, gotIn, message: gotIn || body.message }).toEqual({ caller, status, gotIn: true, message: true });
        expect({ caller, details: othersDetails(item.route, caller, text ?? '') }).toEqual({ caller, details: [] });
        if (item.spends || item.given) {
          world = await buildMine();
          if (item.given) await sql(item.given(world));
        }
      }
      if (item.given) world = await buildMine();
    });
  });

  describe('naming a record of somebody else', () => {
    let mine: World;
    let theirs: World;
    const theirIds = () =>
      (['release', 'otherRelease', 'track', 'audio', 'lyrics', 'contributor', 'otherContributor', 'managedContributor', 'membership',
        'label', 'deal', 'territoryDetail', 'relatedRelease', 'releaseContributor', 'trackContributor', 'rightsController',
        'releaseStore', 'releaseLabel', 'flow', 'delivery', 'workspace', 'workspaceInvitation'] as Key[]).map((key) => theirs[key]);

    beforeAll(async () => {
      theirs = await buildMine();
      mine = await build(people.stranger, workspaces.strangers);
    });

    it.each(FOREIGN_IDS.map((item) => [item.field, item] as const))('%s', async (field, item) => {
      const route = field.slice(0, field.lastIndexOf(' '));
      const ids = (item.ids ?? []).map((key) => mine[key]);
      if (item.query) {
        const { status, text } = await call(`${route}?${item.query(theirs)}`, ids, { token: people.stranger.token });
        expect([200, 400, 403, 404]).toContain(status);
        expect(theirIds().filter((id) => status === 200 && text.includes(id))).toEqual([]);
        return;
      }
      const { status } = await call(route, ids, { token: people.stranger.token, body: item.body?.(mine, theirs) });
      expect({ status, isRefused: [403, 404, item.refusal].includes(status) }).toEqual({ status, isRefused: true });
    });

    // Their record under an address that starts with mine. `member` is in both workspaces, so it cannot be tried.
    const nested = ROWS.filter(({ ids }) => ids.length === 2 && !ids.includes('member') && !ids.includes('manager'));
    it.each(nested.map((item) => [item.route, item] as const))('%s, with a parent of my own', async (route, item) => {
      const caller = item.rule === 'STAFF' ? 'staff' : 'stranger';
      const { status } = await call(route, [mine[item.ids[0]], theirs[item.ids[1]]], { token: people[caller].token, body: item.body?.(mine) });
      expect({ status, isRefused: [403, 404].includes(status) }).toEqual({ status, isRefused: true });
    });

    it('leaves out the details of a related release the caller may not read', async () => {
      await sql(`UPDATE "releases" SET "title" = 'Not out yet' WHERE "id" = $1`, [theirs.release]);
      await sql(`UPDATE "related_releases" SET "related_release_id" = $1 WHERE "id" = $2`, [theirs.release, mine.relatedRelease]);
      const seen = await call('GET releases/:id/related-releases', [mine.release], { token: people.stranger.token }).expect(200);
      expect(seen.body.data).toHaveLength(1);
      expect(seen.text).not.toContain('Not out yet');
      const byStaff = await call('GET releases/:id/related-releases', [mine.release], { token: people.staff.token }).expect(200);
      expect(byStaff.text).toContain('Not out yet');
      await sql(`UPDATE "related_releases" SET "related_release_id" = $1 WHERE "id" = $2`, [mine.otherRelease, mine.relatedRelease]);
    });

    it.each(['owner', 'staff'] as const)('sends no private details of another account in any list: %s', async (caller) => {
      const lists = registered.map(({ route }) => route).filter((route) => route.startsWith('GET ') && !route.includes(':'));
      const found: string[] = [];
      for (const route of lists) {
        for (const query of ['', `releaseId=${theirs.release}`, `trackId=${theirs.track}`]) {
          const { status, text } = await call(`${route}?${query}`, [], {
            token: people[caller].token, workspace: caller === 'owner' ? workspaces.mine : undefined,
          });
          const seen = othersDetails(route, caller, text);
          if (status < 300 && seen.length > 0) found.push(`${route}: ${seen.join(' ')}`);
        }
      }
      expect([...new Set(found)]).toEqual([]);
    });

    it('shows none of them in any list', async () => {
      const lists = registered.map(({ route }) => route).filter((route) => route.startsWith('GET ') && !route.includes(':'));
      expect(lists.length).toBeGreaterThan(20);
      for (const route of lists) {
        const { status, text } = await call(`${route}?size=100`, [], { token: people.stranger.token });
        expect({ route, isError: status >= 500 }).toEqual({ route, isError: false });
        expect({ route, details: othersDetails(route, 'stranger', text) }).toEqual({ route, details: [] });
        expect({ route, found: theirIds().filter((id) => status < 300 && text.includes(id)) }).toEqual({ route, found: [] });
      }
    });
  });

  it('is written down', () => {
    const mark = (item: Row, caller: Caller) => ((RULES[item.rule] as readonly Caller[]).includes(caller) ? 'yes' : '–');
    const lines = [
      '# Who may use each endpoint',
      '',
      'Written by `api/test/access-matrix.e2e-spec.ts`, which tries every cell. Do not edit it by hand: change the test, then run it with `UPDATE_MATRIX=1`.',
      '',
      '- **Owner** runs the workspace the record belongs to. **Editor** and **Viewer** are its other members.',
      '- Any member may also leave a workspace, which uses the endpoint that removes one.',
      '- **Stranger** is an artist with a workspace of their own.',
      '- **Staff** holds every permission. Someone with fewer is refused where one is missing.',
      '- Signed out, every endpoint here answers 401.',
      '',
      '| Endpoint | Owner | Editor | Viewer | Stranger | Staff |',
      '|---|---|---|---|---|---|',
      ...ROWS.map((item) => `| \`${item.route}\` | ${CALLERS.map((caller) => mark(item, caller)).join(' | ')} |`),
      '',
      '## Naming a record of somebody else',
      '',
      'An artist who changes their own record cannot point it at one of these, and a list narrowed to one is refused or empty.',
      '',
      ...FOREIGN_IDS.map(({ field }) => `- \`${field}\``),
      '',
      '## Fields that name something nobody owns',
      '',
      '| Field | Why |',
      '|---|---|',
      ...Object.entries(NOT_OWNED).map(([field, reason]) => `| \`${field}\` | ${reason} |`),
      '',
    ].join('\n');
    if (process.env.UPDATE_MATRIX) {
      mkdirSync(dirname(DOCUMENT), { recursive: true });
      writeFileSync(DOCUMENT, lines);
    }
    expect(existsSync(DOCUMENT) && readFileSync(DOCUMENT, 'utf8')).toBe(lines);
  });
});
