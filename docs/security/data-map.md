# Personal data we hold

What Lens Music knows about people, where it is, who can read it and when it goes. Update this file in the same pull request as a column or a service that changes it. The names in code font are database tables.

## In the database

| Data | Where | Who can read it | Kept |
|---|---|---|---|
| Name, email, phone, country, gender, date of birth, profile picture | `user` | The person; staff with `READ_USER` | While the account exists |
| Password (bcrypt hash) | `user` | Nobody. It never leaves the API | Until it is changed |
| Two-step sign-in key (encrypted) and recovery codes (hashed) | `user_mfa`, `mfa_recovery_codes` | Nobody | Until it is turned off |
| Where someone is signed in: browser, IP address, times | `sessions` | The person | 30 days after the session ends |
| What the bell told someone: the event and the title it was about | `notifications` | The person | 90 days |
| Sign-in attempts: hashed email, IP address | `auth_attempts` | Nobody through the app | 30 days |
| Security events: person, IP address, hashed email | `security_events` | Staff with `READ_AUDIT_LOG` | 12 months |
| Audit log: person, email, IP address, what changed | `audit_logs` | Staff with `READ_AUDIT_LOG` | No limit yet; the owner has to choose one |
| Invitations: name, email, phone | `user_invitations`, `workspace_invitations` | The inviter's workspace; staff with `READ_INVITATION` | No limit yet; the owner has to choose one |
| Links sent by email (hashed) | `password_reset_tokens`, `email_verification_tokens` | Nobody | They work for a short time only |
| Artists and other contributors: name, email, phone, country, gender, date of birth, profile links, IPI, IPN, ISNI | `contributors` | Members of the workspace; managers assigned to that contributor; staff who review | While the workspace keeps them. A deleted one stays on releases already submitted |
| Verification requests: links, notes, decision | `contributor_verification_requests` | Members of the workspace; verifiers | With the contributor |
| Who wrote, performed and owns the rights to a song | `track_contributors`, `release_contributors`, `track_rights_controllers` | Members of the workspace; staff. Sent to stores | With the release |

## When someone deletes their account

They ask under Settings, Security, with their password and a two-step code. It happens 14 days later unless they cancel.

- **Removed:** everything in the `user` row that says who they were, their sign-in, sessions' addresses, roles, memberships and invitations to them. In workspaces that nobody else is in: contact details, gender and date of birth of contributors, the email address of labels, and open verification requests.
- **Kept under "Deleted account":** releases, credits, artist names, splits, the ledger, payouts and audit entries. Audit entries lose the email and IP address.
- **Goes later, as in the tables:** security events after 12 months, identity documents 90 days after the request is closed, backups.

A copy of one's own data is on the same page.

## Outside the database

| Data | Where | Who can read it | Kept |
|---|---|---|---|
| Identity documents for verification | Cloudinary, private | Owners and editors of the workspace, and verifiers, through the API | 90 days after the decision |
| Audio | Cloudinary, private | Members of the workspace and staff, with a link that works for 10 minutes | 30 days after it is deleted in Lens |
| Artwork and profile pictures | Cloudinary, public | Anyone with the address | While in use |
| Files partners send back about deliveries | `partner_inbound_files` | Nobody in the interface; database access only | With the partner |
| Sales reports from partners: titles, artist names, units and amounts | `report_files`, `sales_lines`; the file itself beside the delivery packages | Staff with `READ_REPORTS` | Not removed: they are accounting records |
| Who shares a track's earnings: email address, share, answer | `split_sheets`, `split_shares` | Owners of the release's workspace; each payee sees only their own share | Not removed: they say who agreed to what |
| Payouts: amounts, rate, the bank's reference, who asked and who approved. **No bank details** | `payouts` | Owners of the workspace; staff with `MANAGE_PAYOUTS` | Not removed: they are accounting records |
| What each workspace, partner and Lens is owed | `ledger_accounts`, `ledger_transactions`, `ledger_entries` | Staff with `READ_REPORTS`, as totals per report | Never: the database refuses to change or delete them. They name workspaces and releases, not people |
| Delivery packages: audio, artwork, credits | The server's disk or private Cloudinary storage | Staff with `MANAGE_DELIVERY` | 90 days |
| Email address, name and the text of each email | Resend | Whoever has the Resend account | As set at Resend |
| Release data and credits | Stores and delivery partners | Them | Under their terms |
| API log: ids, addresses called, errors. No passwords, tokens or emails | The host | Whoever has the host account | As set at the host |
| Encrypted backups of the whole database | Where the owner chooses | Whoever holds the private key | 30 days, and one a month for 12 months |

Data deleted in the app stays in backups until they are removed. If a backup is restored, delete it again.
