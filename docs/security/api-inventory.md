# Every endpoint

Written by `api/test/route-guards.e2e-spec.ts`. Do not edit it by hand: run that test with `UPDATE_MATRIX=1`.

- **Public**: no account is needed. The reason is beside it.
- **Signed in**: any artist can call it. For a record, it also has to be in a workspace of theirs: see `access-matrix.md`.
- **Staff**: it needs a permission that artists do not have.

223 endpoints: 15 public, 132 signed in, 76 staff.

| Endpoint | Who | Permission, or why none |
|---|---|---|
| `DELETE /api/account/deletion` | Signed in | any signed-in user keeps their own account |
| `GET /api/account/deletion` | Signed in | any signed-in user deletes their own account |
| `POST /api/account/deletion` | Signed in | any signed-in user deletes their own account |
| `POST /api/account/export` | Signed in | any signed-in user takes a copy of their own data |
| `GET /api/audio` | Public | the link carries its own permission, for 10 minutes |
| `GET /api/audit-logs` | Staff | `READ_AUDIT_LOG` |
| `POST /api/auth/email/resend` | Signed in | any signed-in user asks for their own confirmation link |
| `POST /api/auth/email/verify` | Public | the confirmation link is the proof |
| `POST /api/auth/invitations/:id/approve` | Staff | `APPROVE_INVITATION` |
| `POST /api/auth/invitations/:id/revoke` | Staff | `REVOKE_INVITATION` |
| `POST /api/auth/invitations/bulk` | Staff | `CREATE_INVITATION` |
| `POST /api/auth/invitations/check` | Public | the invitation link is the proof |
| `POST /api/auth/invitations/complete` | Public | the invitation link is the proof |
| `POST /api/auth/invitations/request` | Public | asking for an invitation |
| `GET /api/auth/invitations` | Staff | `READ_INVITATION` |
| `POST /api/auth/invitations` | Staff | `CREATE_INVITATION` |
| `POST /api/auth/login/code` | Public | signing in |
| `POST /api/auth/login` | Public | signing in |
| `POST /api/auth/logout` | Public | the refresh cookie says which session ends |
| `GET /api/auth/me` | Signed in | any signed-in user reads their own session |
| `POST /api/auth/mfa/confirm` | Signed in | any signed-in user manages their own two-step sign-in |
| `POST /api/auth/mfa/disable` | Signed in | any signed-in user manages their own two-step sign-in |
| `POST /api/auth/mfa/recovery-codes` | Signed in | any signed-in user manages their own two-step sign-in |
| `POST /api/auth/mfa/setup` | Signed in | any signed-in user manages their own two-step sign-in |
| `GET /api/auth/mfa` | Signed in | any signed-in user manages their own two-step sign-in |
| `POST /api/auth/password-reset/check` | Public | the reset link is the proof |
| `POST /api/auth/password-reset/confirm` | Public | the reset link is the proof |
| `POST /api/auth/password-reset/request` | Public | forgotten password |
| `POST /api/auth/password` | Signed in | any signed-in user changes their own password |
| `PATCH /api/auth/profile` | Signed in | `UPDATE_OWN_PROFILE` |
| `POST /api/auth/refresh` | Public | the refresh cookie is the proof |
| `POST /api/auth/register` | Public | open sign-up |
| `DELETE /api/auth/sessions/:id` | Signed in | any signed-in user ends their own sessions |
| `DELETE /api/auth/sessions` | Signed in | any signed-in user ends their own sessions |
| `GET /api/auth/sessions` | Signed in | any signed-in user sees their own sessions |
| `DELETE /api/contributor-memberships/:id` | Signed in | `UPDATE_CONTRIBUTOR` |
| `GET /api/contributor-memberships` | Signed in | `READ_CONTRIBUTOR` |
| `POST /api/contributor-memberships` | Signed in | `UPDATE_CONTRIBUTOR` |
| `DELETE /api/contributors/:id/managers/:userId` | Staff | `ASSIGN_CONTRIBUTOR_MANAGER` |
| `GET /api/contributors/:id/managers` | Staff | `ASSIGN_CONTRIBUTOR_MANAGER` |
| `POST /api/contributors/:id/managers` | Staff | `ASSIGN_CONTRIBUTOR_MANAGER` |
| `POST /api/contributors/:id/request-verification` | Signed in | `UPDATE_CONTRIBUTOR` |
| `GET /api/contributors/:id/verification-requests` | Staff | `READ_CONTRIBUTOR`, `VERIFY_CONTRIBUTOR` |
| `DELETE /api/contributors/:id` | Signed in | `DELETE_CONTRIBUTOR` |
| `GET /api/contributors/:id` | Signed in | `READ_CONTRIBUTOR` |
| `PATCH /api/contributors/:id` | Signed in | `UPDATE_CONTRIBUTOR` |
| `GET /api/contributors` | Signed in | `READ_CONTRIBUTOR` |
| `POST /api/contributors` | Signed in | `CREATE_CONTRIBUTOR` |
| `GET /api/dashboard/summary` | Signed in | `READ_RELEASE` |
| `POST /api/deliveries/:id/cancel` | Staff | `MANAGE_DELIVERY` |
| `POST /api/deliveries/:id/mark-sent` | Staff | `MANAGE_DELIVERY` |
| `GET /api/deliveries/:id/package` | Staff | `MANAGE_DELIVERY` |
| `POST /api/deliveries/:id/retry` | Staff | `MANAGE_DELIVERY` |
| `POST /api/deliveries/:id/status` | Staff | `MANAGE_DELIVERY` |
| `GET /api/deliveries/:id` | Staff | `READ_DELIVERY` |
| `GET /api/deliveries/summary` | Staff | `READ_DELIVERY` |
| `GET /api/deliveries/takedown-requests` | Staff | `READ_DELIVERY` |
| `GET /api/deliveries` | Staff | `READ_DELIVERY` |
| `PATCH /api/delivery-partners/:id` | Staff | `MANAGE_PARTNERS` |
| `GET /api/delivery-partners` | Staff | `READ_DELIVERY` |
| `POST /api/delivery-partners` | Staff | `MANAGE_PARTNERS` |
| `GET /api/genres` | Signed in | `READ_GENRE` |
| `POST /api/genres` | Staff | `CREATE_GENRE` |
| `GET /api/health/ready` | Public | monitoring checks that the API can work |
| `GET /api/health` | Public | the host checks that the API runs |
| `GET /api/identifiers/summary` | Staff | `MANAGE_ALL_RELEASES` |
| `POST /api/identifiers/upcs/import` | Staff | `MANAGE_ALL_RELEASES` |
| `GET /api/jobs/failed` | Staff | `MANAGE_ALL_RELEASES` |
| `DELETE /api/labels/:id` | Signed in | `MANAGE_LABEL` |
| `GET /api/labels/:id` | Signed in | `READ_LABEL` |
| `PATCH /api/labels/:id` | Signed in | `MANAGE_LABEL` |
| `GET /api/labels` | Signed in | `READ_LABEL` |
| `POST /api/labels` | Signed in | `MANAGE_LABEL` |
| `DELETE /api/lyrics/:id` | Signed in | `DELETE_LYRICS` |
| `GET /api/lyrics/:id` | Signed in | `READ_LYRICS` |
| `PATCH /api/lyrics/:id` | Signed in | `UPDATE_LYRICS` |
| `GET /api/lyrics` | Signed in | `READ_LYRICS` |
| `POST /api/lyrics` | Signed in | `CREATE_LYRICS` |
| `PUT /api/notifications/read` | Signed in | any signed-in user marks their own notifications as read |
| `GET /api/notifications/settings` | Signed in | any signed-in user chooses their own emails |
| `PUT /api/notifications/settings` | Signed in | any signed-in user chooses their own emails |
| `GET /api/notifications` | Signed in | any signed-in user reads what is under their own bell |
| `POST /api/payouts/:id/approve` | Staff | `MANAGE_PAYOUTS` |
| `POST /api/payouts/:id/decline` | Staff | `MANAGE_PAYOUTS` |
| `POST /api/payouts/:id/fail` | Staff | `MANAGE_PAYOUTS` |
| `POST /api/payouts/:id/paid` | Staff | `MANAGE_PAYOUTS` |
| `GET /api/payouts` | Staff | `MANAGE_PAYOUTS` |
| `GET /api/permissions` | Signed in | the list of permission names is the same for every signed-in user |
| `DELETE /api/release-contributors/:id` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/release-contributors/:id` | Signed in | `UPDATE_RELEASE` |
| `POST /api/release-contributors/bulk` | Signed in | `UPDATE_RELEASE` |
| `GET /api/release-contributors` | Signed in | `READ_RELEASE` |
| `POST /api/release-contributors` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/release-navigation-flows/:id/complete` | Signed in | `UPDATE_RELEASE` |
| `GET /api/release-navigation-flows` | Signed in | `READ_RELEASE` |
| `POST /api/release-navigation-flows` | Signed in | `UPDATE_RELEASE` |
| `POST /api/releases/:id/approve` | Staff | `APPROVE_RELEASE` |
| `POST /api/releases/:id/cover-art` | Signed in | `UPDATE_RELEASE` |
| `DELETE /api/releases/:id/genres` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:id/genres` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:id/genres` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:id/history` | Signed in | `READ_RELEASE` |
| `PATCH /api/releases/:id/overview` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:id/readiness` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:id/reject` | Staff | `REJECT_RELEASE` |
| `POST /api/releases/:id/review/claim` | Staff | `REVIEW_RELEASE` |
| `POST /api/releases/:id/review/release` | Staff | `REVIEW_RELEASE` |
| `GET /api/releases/:id/review` | Staff | `REVIEW_RELEASE` |
| `GET /api/releases/:id/revision` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:id/revision` | Signed in | `UPDATE_RELEASE` |
| `DELETE /api/releases/:id/stores/:releaseStoreId` | Signed in | `ASSIGN_RELEASE_STORE` |
| `GET /api/releases/:id/stores` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:id/stores` | Signed in | `ASSIGN_RELEASE_STORE` |
| `POST /api/releases/:id/submit` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/releases/:id/territories` | Signed in | `UPDATE_RELEASE` |
| `POST /api/releases/:id/validate` | Signed in | `UPDATE_RELEASE` |
| `POST /api/releases/:id/workspace` | Staff | `MANAGE_ALL_RELEASES` |
| `DELETE /api/releases/:id` | Signed in | `DELETE_RELEASE` |
| `GET /api/releases/:id` | Signed in | `READ_RELEASE` |
| `PATCH /api/releases/:id` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:releaseId/audio/sign` | Signed in | `CREATE_TRACK` |
| `DELETE /api/releases/:releaseId/deals/:dealId` | Staff | `MANAGE_DEALS` |
| `PATCH /api/releases/:releaseId/deals/:dealId` | Staff | `MANAGE_DEALS` |
| `GET /api/releases/:releaseId/deals` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:releaseId/deals` | Staff | `MANAGE_DEALS` |
| `POST /api/releases/:releaseId/deliver` | Staff | `MANAGE_DELIVERY` |
| `GET /api/releases/:releaseId/delivery/blockers` | Staff | `REVIEW_RELEASE`, `MANAGE_DELIVERY` |
| `GET /api/releases/:releaseId/delivery` | Signed in | `READ_RELEASE` |
| `DELETE /api/releases/:releaseId/labels/:releaseLabelId` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/releases/:releaseId/labels/:releaseLabelId` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:releaseId/labels` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:releaseId/labels` | Signed in | `UPDATE_RELEASE` |
| `DELETE /api/releases/:releaseId/related-releases/:id` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/releases/:releaseId/related-releases/:id` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:releaseId/related-releases` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:releaseId/related-releases` | Signed in | `UPDATE_RELEASE` |
| `POST /api/releases/:releaseId/takedown-request/approve` | Staff | `APPROVE_TAKEDOWN` |
| `POST /api/releases/:releaseId/takedown-request/decline` | Staff | `APPROVE_TAKEDOWN` |
| `POST /api/releases/:releaseId/takedown-request` | Signed in | `REQUEST_TAKEDOWN` |
| `DELETE /api/releases/:releaseId/territory-details/:id` | Signed in | `UPDATE_RELEASE` |
| `PATCH /api/releases/:releaseId/territory-details/:id` | Signed in | `UPDATE_RELEASE` |
| `GET /api/releases/:releaseId/territory-details` | Signed in | `READ_RELEASE` |
| `POST /api/releases/:releaseId/territory-details` | Signed in | `UPDATE_RELEASE` |
| `POST /api/releases/:releaseId/tracks/bulk` | Signed in | `CREATE_TRACK` |
| `GET /api/releases/review/queue` | Staff | `REVIEW_RELEASE` |
| `GET /api/releases` | Signed in | `READ_RELEASE` |
| `POST /api/releases` | Signed in | `CREATE_RELEASE` |
| `POST /api/reports/:id/post` | Staff | `MANAGE_PAYOUTS` |
| `POST /api/reports/:id/postings/:transactionId/undo` | Staff | `MANAGE_PAYOUTS` |
| `POST /api/reports/:id/run` | Staff | `IMPORT_REPORTS` |
| `GET /api/reports/:id/unmatched.csv` | Staff | `READ_REPORTS` |
| `GET /api/reports/:id/unmatched` | Staff | `READ_REPORTS` |
| `GET /api/reports/:id` | Staff | `READ_REPORTS` |
| `GET /api/reports/partners` | Staff | `IMPORT_REPORTS` |
| `GET /api/reports` | Staff | `READ_REPORTS` |
| `POST /api/reports` | Staff | `IMPORT_REPORTS` |
| `PUT /api/roles/:id/permissions` | Staff | `MANAGE_ROLE` |
| `DELETE /api/roles/:id` | Staff | `MANAGE_ROLE` |
| `GET /api/roles/:id` | Staff | `READ_ROLE` |
| `PATCH /api/roles/:id` | Staff | `MANAGE_ROLE` |
| `GET /api/roles` | Staff | `READ_ROLE` |
| `POST /api/roles` | Staff | `MANAGE_ROLE` |
| `GET /api/security-events` | Staff | `READ_AUDIT_LOG` |
| `POST /api/splits/:shareId/answer` | Signed in | any signed-in user; only what was sent to their own address |
| `GET /api/splits` | Signed in | any signed-in user; only what was sent to their own address |
| `GET /api/static-release-navigation` | Signed in | `READ_RELEASE` |
| `GET /api/store-routes` | Staff | `READ_DELIVERY` |
| `GET /api/stores/:id` | Signed in | `READ_STORE` |
| `PATCH /api/stores/:id` | Staff | `UPDATE_STORE` |
| `PUT /api/stores/:storeId/route` | Staff | `MANAGE_PARTNERS` |
| `GET /api/stores` | Signed in | `READ_STORE` |
| `DELETE /api/track-contributors/:id` | Signed in | `UPDATE_TRACK` |
| `PATCH /api/track-contributors/:id` | Signed in | `UPDATE_TRACK` |
| `POST /api/track-contributors/bulk` | Signed in | `UPDATE_TRACK` |
| `GET /api/track-contributors` | Signed in | `READ_TRACK` |
| `POST /api/track-contributors` | Signed in | `UPDATE_TRACK` |
| `GET /api/tracks/:id/audio/:audioFileId/url` | Signed in | `READ_TRACK` |
| `DELETE /api/tracks/:id/audio/:audioFileId` | Signed in | `UPDATE_TRACK` |
| `POST /api/tracks/:id/audio/register` | Signed in | `UPDATE_TRACK` |
| `GET /api/tracks/:id/audio/sign` | Signed in | `UPDATE_TRACK` |
| `POST /api/tracks/:id/audio` | Signed in | `UPDATE_TRACK` |
| `POST /api/tracks/:id/validate` | Signed in | `UPDATE_TRACK` |
| `DELETE /api/tracks/:id` | Signed in | `DELETE_TRACK` |
| `GET /api/tracks/:id` | Signed in | `READ_TRACK` |
| `PATCH /api/tracks/:id` | Signed in | `UPDATE_TRACK` |
| `DELETE /api/tracks/:trackId/rights-controllers/:trcId` | Signed in | `UPDATE_TRACK` |
| `PATCH /api/tracks/:trackId/rights-controllers/:trcId` | Signed in | `UPDATE_TRACK` |
| `GET /api/tracks/:trackId/rights-controllers` | Signed in | `READ_TRACK` |
| `POST /api/tracks/:trackId/rights-controllers` | Signed in | `UPDATE_TRACK` |
| `DELETE /api/tracks/:trackId/splits/waiting` | Signed in | `READ_EARNINGS`, `UPDATE_TRACK` |
| `GET /api/tracks/:trackId/splits` | Signed in | `READ_EARNINGS` |
| `POST /api/tracks/:trackId/splits` | Signed in | `READ_EARNINGS`, `UPDATE_TRACK` |
| `GET /api/tracks/catalogue` | Signed in | `READ_TRACK` |
| `PATCH /api/tracks/reorder` | Signed in | `UPDATE_TRACK` |
| `GET /api/tracks` | Signed in | `READ_TRACK` |
| `POST /api/tracks` | Signed in | `CREATE_TRACK` |
| `DELETE /api/users/:id/mfa` | Staff | `UPDATE_USER` |
| `PUT /api/users/:id/roles` | Staff | `ASSIGN_ROLE` |
| `PATCH /api/users/:id/status` | Staff | `UPDATE_USER` |
| `GET /api/users/:id` | Staff | `READ_USER` |
| `GET /api/users` | Staff | `READ_USER` |
| `POST /api/verification-requests/:id/claim` | Staff | `VERIFY_CONTRIBUTOR` |
| `POST /api/verification-requests/:id/decision` | Staff | `VERIFY_CONTRIBUTOR` |
| `GET /api/verification-requests/:id/files/:fileId` | Staff | `READ_CONTRIBUTOR`, `VERIFY_CONTRIBUTOR` |
| `POST /api/verification-requests/:id/release` | Staff | `VERIFY_CONTRIBUTOR` |
| `GET /api/verification-requests/:id` | Staff | `VERIFY_CONTRIBUTOR` |
| `GET /api/verification-requests/reasons` | Staff | `VERIFY_CONTRIBUTOR` |
| `GET /api/verification-requests` | Staff | `VERIFY_CONTRIBUTOR` |
| `GET /api/workspaces/:id/earnings/history` | Signed in | `READ_EARNINGS` |
| `GET /api/workspaces/:id/earnings` | Signed in | `READ_EARNINGS` |
| `DELETE /api/workspaces/:id/invitations/:invitationId` | Signed in | any signed-in user; their role in the workspace decides |
| `DELETE /api/workspaces/:id/members/:userId` | Signed in | any signed-in user; their role in the workspace decides |
| `PATCH /api/workspaces/:id/members/:userId` | Signed in | any signed-in user; their role in the workspace decides |
| `GET /api/workspaces/:id/members` | Signed in | any signed-in user; their role in the workspace decides |
| `POST /api/workspaces/:id/members` | Signed in | any signed-in user; their role in the workspace decides |
| `POST /api/workspaces/:id/payouts/:payoutId/cancel` | Signed in | `READ_EARNINGS` |
| `GET /api/workspaces/:id/payouts` | Signed in | `READ_EARNINGS` |
| `POST /api/workspaces/:id/payouts` | Signed in | `READ_EARNINGS` |
| `GET /api/workspaces/:id/roster` | Signed in | `READ_CONTRIBUTOR` |
| `GET /api/workspaces/:id` | Signed in | any signed-in user; their role in the workspace decides |
| `PATCH /api/workspaces/:id` | Signed in | any signed-in user; their role in the workspace decides |
| `GET /api/workspaces` | Signed in | any signed-in user; their role in the workspace decides |
| `POST /api/workspaces` | Signed in | any signed-in user; their role in the workspace decides |
