# Who may use each endpoint

Written by `api/test/access-matrix.e2e-spec.ts`, which tries every cell. Do not edit it by hand: change the test, then run it with `UPDATE_MATRIX=1`.

- **Owner** runs the workspace the record belongs to. **Editor** and **Viewer** are its other members.
- Any member may also leave a workspace, which uses the endpoint that removes one.
- **Stranger** is an artist with a workspace of their own.
- **Staff** holds every permission. Someone with fewer is refused where one is missing.
- Signed out, every endpoint here answers 401.

| Endpoint | Owner | Editor | Viewer | Stranger | Staff |
|---|---|---|---|---|---|
| `GET releases/:id` | yes | yes | yes | – | yes |
| `PATCH releases/:id` | yes | yes | – | – | yes |
| `PATCH releases/:id/overview` | yes | yes | – | – | yes |
| `PATCH releases/:id/territories` | yes | yes | – | – | yes |
| `POST releases/:id/cover-art` | yes | yes | – | – | yes |
| `POST releases/:id/genres` | yes | yes | – | – | yes |
| `GET releases/:id/genres` | yes | yes | yes | – | yes |
| `DELETE releases/:id/genres` | yes | yes | – | – | yes |
| `GET releases/:id/readiness` | yes | yes | yes | – | yes |
| `POST releases/:id/validate` | yes | yes | – | – | yes |
| `POST releases/:id/submit` | yes | yes | – | – | yes |
| `GET releases/:id/history` | yes | yes | yes | – | yes |
| `POST releases/:id/revision` | yes | yes | – | – | yes |
| `GET releases/:id/revision` | yes | yes | yes | – | yes |
| `DELETE releases/:id` | yes | yes | – | – | yes |
| `POST releases/:id/workspace` | – | – | – | – | yes |
| `GET releases/:id/stores` | yes | yes | yes | – | yes |
| `POST releases/:id/stores` | yes | yes | – | – | yes |
| `DELETE releases/:id/stores/:releaseStoreId` | yes | yes | – | – | yes |
| `GET releases/:id/review` | – | – | – | – | yes |
| `POST releases/:id/review/claim` | – | – | – | – | yes |
| `POST releases/:id/review/release` | – | – | – | – | yes |
| `POST releases/:id/approve` | – | – | – | – | yes |
| `POST releases/:id/reject` | – | – | – | – | yes |
| `GET tracks/:id` | yes | yes | yes | – | yes |
| `PATCH tracks/:id` | yes | yes | – | – | yes |
| `DELETE tracks/:id` | yes | yes | – | – | yes |
| `POST tracks/:id/validate` | yes | yes | – | – | yes |
| `GET tracks/:id/audio/sign` | yes | yes | – | – | yes |
| `GET tracks/:id/audio/:audioFileId/url` | yes | yes | yes | – | yes |
| `POST tracks/:id/audio/register` | yes | yes | – | – | yes |
| `POST tracks/:id/audio` | yes | yes | – | – | yes |
| `DELETE tracks/:id/audio/:audioFileId` | yes | yes | – | – | yes |
| `GET releases/:releaseId/audio/sign` | yes | yes | – | – | yes |
| `POST releases/:releaseId/tracks/bulk` | yes | yes | – | – | yes |
| `GET lyrics/:id` | yes | yes | yes | – | yes |
| `PATCH lyrics/:id` | yes | yes | – | – | yes |
| `DELETE lyrics/:id` | yes | yes | – | – | yes |
| `PATCH release-contributors/:id` | yes | yes | – | – | yes |
| `DELETE release-contributors/:id` | yes | yes | – | – | yes |
| `PATCH track-contributors/:id` | yes | yes | – | – | yes |
| `DELETE track-contributors/:id` | yes | yes | – | – | yes |
| `GET tracks/:trackId/rights-controllers` | yes | yes | yes | – | yes |
| `POST tracks/:trackId/rights-controllers` | yes | yes | – | – | yes |
| `PATCH tracks/:trackId/rights-controllers/:trcId` | yes | yes | – | – | yes |
| `DELETE tracks/:trackId/rights-controllers/:trcId` | yes | yes | – | – | yes |
| `GET releases/:releaseId/labels` | yes | yes | yes | – | yes |
| `POST releases/:releaseId/labels` | yes | yes | – | – | yes |
| `PATCH releases/:releaseId/labels/:releaseLabelId` | yes | yes | – | – | yes |
| `DELETE releases/:releaseId/labels/:releaseLabelId` | yes | yes | – | – | yes |
| `GET releases/:releaseId/deals` | yes | yes | yes | – | yes |
| `POST releases/:releaseId/deals` | – | – | – | – | yes |
| `PATCH releases/:releaseId/deals/:dealId` | – | – | – | – | yes |
| `DELETE releases/:releaseId/deals/:dealId` | – | – | – | – | yes |
| `GET releases/:releaseId/territory-details` | yes | yes | yes | – | yes |
| `POST releases/:releaseId/territory-details` | yes | yes | – | – | yes |
| `PATCH releases/:releaseId/territory-details/:id` | yes | yes | – | – | yes |
| `DELETE releases/:releaseId/territory-details/:id` | yes | yes | – | – | yes |
| `GET releases/:releaseId/related-releases` | yes | yes | yes | – | yes |
| `POST releases/:releaseId/related-releases` | yes | yes | – | – | yes |
| `PATCH releases/:releaseId/related-releases/:id` | yes | yes | – | – | yes |
| `DELETE releases/:releaseId/related-releases/:id` | yes | yes | – | – | yes |
| `PATCH release-navigation-flows/:id/complete` | yes | yes | – | – | yes |
| `GET contributors/:id` | yes | yes | yes | – | yes |
| `PATCH contributors/:id` | yes | yes | – | – | yes |
| `DELETE contributors/:id` | yes | yes | – | – | yes |
| `GET contributors/:id/verification-requests` | yes | yes | – | – | yes |
| `POST contributors/:id/request-verification` | yes | yes | – | – | yes |
| `GET contributors/:id/managers` | – | – | – | – | yes |
| `POST contributors/:id/managers` | – | – | – | – | yes |
| `DELETE contributors/:id/managers/:userId` | – | – | – | – | yes |
| `DELETE contributor-memberships/:id` | yes | yes | – | – | yes |
| `GET verification-requests/:id` | – | – | – | – | yes |
| `GET verification-requests/:id/files/:fileId` | yes | yes | – | – | yes |
| `POST verification-requests/:id/claim` | – | – | – | – | yes |
| `POST verification-requests/:id/release` | – | – | – | – | yes |
| `POST verification-requests/:id/decision` | – | – | – | – | yes |
| `GET labels/:id` | yes | yes | yes | – | yes |
| `PATCH labels/:id` | yes | yes | – | – | yes |
| `DELETE labels/:id` | yes | yes | – | – | yes |
| `GET workspaces/:id` | yes | yes | yes | – | – |
| `PATCH workspaces/:id` | yes | – | – | – | – |
| `GET workspaces/:id/members` | yes | yes | yes | – | – |
| `POST workspaces/:id/members` | yes | – | – | – | – |
| `PATCH workspaces/:id/members/:userId` | yes | – | – | – | – |
| `DELETE workspaces/:id/members/:userId` | yes | – | – | – | – |
| `DELETE workspaces/:id/invitations/:invitationId` | yes | – | – | – | – |
| `GET workspaces/:id/roster` | yes | yes | yes | – | – |
| `GET deliveries/:id` | – | – | – | – | yes |
| `POST deliveries/:id/retry` | – | – | – | – | yes |
| `POST deliveries/:id/cancel` | – | – | – | – | yes |
| `POST deliveries/:id/mark-sent` | – | – | – | – | yes |
| `POST deliveries/:id/status` | – | – | – | – | yes |
| `GET deliveries/:id/package` | – | – | – | – | yes |
| `GET releases/:releaseId/delivery` | yes | yes | yes | – | yes |
| `GET releases/:releaseId/delivery/blockers` | – | – | – | – | yes |
| `POST releases/:releaseId/deliver` | – | – | – | – | yes |
| `POST releases/:releaseId/takedown-request` | yes | yes | – | – | yes |
| `POST releases/:releaseId/takedown-request/approve` | – | – | – | – | yes |
| `POST releases/:releaseId/takedown-request/decline` | – | – | – | – | yes |
| `PATCH delivery-partners/:id` | – | – | – | – | yes |
| `GET tracks/:trackId/splits` | yes | – | – | – | – |
| `POST tracks/:trackId/splits` | yes | – | – | – | – |
| `DELETE tracks/:trackId/splits/waiting` | yes | – | – | – | – |
| `POST splits/:shareId/answer` | yes | – | – | – | – |
| `GET workspaces/:id/payouts` | yes | – | – | – | – |
| `POST workspaces/:id/payouts` | yes | – | – | – | – |
| `POST workspaces/:id/payouts/:payoutId/cancel` | yes | – | – | – | – |
| `POST payouts/:id/approve` | – | – | – | – | yes |
| `POST payouts/:id/decline` | – | – | – | – | yes |
| `POST payouts/:id/paid` | – | – | – | – | yes |
| `POST payouts/:id/fail` | – | – | – | – | yes |
| `GET workspaces/:id/earnings` | yes | – | – | – | – |
| `GET workspaces/:id/earnings/history` | yes | – | – | – | – |
| `GET reports/:id` | – | – | – | – | yes |
| `GET reports/:id/unmatched` | – | – | – | – | yes |
| `GET reports/:id/unmatched.csv` | – | – | – | – | yes |
| `POST reports/:id/run` | – | – | – | – | yes |
| `POST reports/:id/post` | – | – | – | – | yes |
| `POST reports/:id/postings/:transactionId/undo` | – | – | – | – | yes |
| `PUT stores/:storeId/route` | – | – | – | – | yes |
| `GET stores/:id` | yes | yes | yes | yes | yes |
| `PATCH stores/:id` | – | – | – | – | yes |
| `GET users/:id` | – | – | – | – | yes |
| `PUT users/:id/roles` | – | – | – | – | yes |
| `PATCH users/:id/status` | – | – | – | – | yes |
| `DELETE users/:id/mfa` | – | – | – | – | yes |
| `DELETE auth/sessions/:id` | yes | – | – | – | – |
| `POST auth/invitations/:id/revoke` | – | – | – | – | yes |
| `POST auth/invitations/:id/approve` | – | – | – | – | yes |
| `GET roles/:id` | – | – | – | – | yes |
| `PATCH roles/:id` | – | – | – | – | yes |
| `PUT roles/:id/permissions` | – | – | – | – | yes |
| `DELETE roles/:id` | – | – | – | – | yes |

## Naming a record of somebody else

An artist who changes their own record cannot point it at one of these, and a list narrowed to one is refused or empty.

- `POST releases mainArtistId`
- `PATCH releases/:id mainArtistIds`
- `PATCH releases/:id primaryLabelId`
- `POST releases/:releaseId/labels labelId`
- `POST releases/:releaseId/related-releases relatedReleaseId`
- `PATCH releases/:releaseId/related-releases/:id relatedReleaseId`
- `PATCH workspaces/:id defaultLabelId`
- `POST lyrics trackId`
- `POST release-navigation-flows releaseId`
- `POST contributors parentContributorId`
- `POST contributor-memberships parentContributorId`
- `POST contributor-memberships memberContributorId`
- `POST tracks releaseId`
- `PATCH tracks/reorder releaseId`
- `PATCH tracks/reorder trackIds`
- `POST track-contributors/bulk trackId`
- `POST track-contributors/bulk contributorId`
- `POST track-contributors trackId`
- `POST track-contributors contributorId`
- `POST release-contributors/bulk releaseId`
- `POST release-contributors/bulk contributorId`
- `POST release-contributors releaseId`
- `POST release-contributors contributorId`
- `POST tracks/:trackId/rights-controllers contributorId`
- `PATCH tracks/:trackId/rights-controllers/:trcId contributorId`
- `POST tracks/:trackId/rights-controllers labelId`
- `PATCH tracks/:trackId/rights-controllers/:trcId labelId`
- `GET releases ?createdById`
- `GET releases ?artistId`
- `GET lyrics ?trackId`
- `GET tracks ?releaseId`
- `GET release-navigation-flows ?releaseId`
- `GET contributor-memberships ?parentContributorId`
- `GET contributor-memberships ?memberContributorId`
- `GET dashboard/summary ?artistId`
- `GET release-contributors ?releaseId`
- `GET track-contributors ?trackId`

## Fields that name something nobody owns

| Field | Why |
|---|---|
| `PATCH releases/:id primaryGenreId` | the list is the same for everyone |
| `PATCH releases/:id secondaryGenreId` | the list is the same for everyone |
| `PATCH releases/:id storeIds` | the list is the same for everyone |
| `POST releases/:id/genres genreId` | the list is the same for everyone |
| `POST releases/:id/stores storeIds` | the list is the same for everyone |
| `GET genres ?parentId` | the list is the same for everyone |
| `POST release-navigation-flows staticReleaseNavigationId` | the list is the same for everyone |
| `POST tracks/:id/audio/register publicId` | the name of a stored file; `upload-limits` tests that only one we signed for is taken |
| `POST releases/:id/workspace workspaceId` | only staff may call it, and they reach every record |
| `POST releases/:releaseId/deals storeId` | only staff may call it, and they reach every record |
| `PATCH releases/:releaseId/deals/:dealId storeId` | only staff may call it, and they reach every record |
| `GET deliveries ?partnerId` | only staff may call it, and they reach every record |
| `GET deliveries ?releaseId` | only staff may call it, and they reach every record |
| `POST deliveries/:id/status storeId` | only staff may call it, and they reach every record |
| `PUT stores/:storeId/route partnerId` | only staff may call it, and they reach every record |
| `POST reports partnerId` | only staff may call it, and they reach every record |
| `POST genres parentId` | only staff may call it, and they reach every record |
| `GET audit-logs ?actorId` | only staff may call it, and they reach every record |
| `GET audit-logs ?entityId` | only staff may call it, and they reach every record |
| `POST contributors/:id/managers userId` | only staff may call it, and they reach every record |
| `POST auth/invitations roleIds` | `rbac` tests that nobody grants what they do not hold |
| `PUT users/:id/roles roleIds` | `rbac` tests that nobody grants what they do not hold |
| `POST releases/:releaseId/related-releases externalId` | an identifier from outside Lens Music |
| `PATCH releases/:releaseId/related-releases/:id externalId` | an identifier from outside Lens Music |
| `POST labels ddexPartyId` | an identifier from outside Lens Music |
| `PATCH labels/:id ddexPartyId` | an identifier from outside Lens Music |
