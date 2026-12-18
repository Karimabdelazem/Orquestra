# Orquestra operations integration

This is a local implementation of Attendance, Venue Operations, Evaluation and Communication. It adds eight NestJS applications and a proposed gateway for those eight routes. Existing preview routes keep their local state. The connected UI lives under `frontend/app/operations`. Confirm the shared gateway, endpoint DTOs and authorization policy with the other package owners before merging. There are no implementations of the other six services here.

## Run with the broker

Use Node 24, npm and Docker Compose v2 with the Docker daemon running. Stop the fast demo first. These commands start PostgreSQL and RabbitMQ in Docker. Each NestJS service and the gateway then runs in its own local Node process. Database volumes are separate from fast demo data. Preserve the generated local credentials across restarts.

~~~powershell
npm ci
npm run setup
npm run infra:up
npm run generate
npm run migrate
npm test
npm run dev
~~~

Use a second terminal at the root. Run the integration suite against the running apps, then start Next.js. Use the original frontend lockfile for the frontend install.

~~~powershell
npm run test:integration
npm --prefix frontend ci
npm --prefix frontend run dev -- -H 127.0.0.1
~~~

Open the complete link from the backend terminal on localhost port 3000. Stop both terminals with Ctrl+C, then run `npm run infra:stop` to keep the volumes. To run one service after building, use the corresponding entry point, for example `node --env-file=.orquestra/.env dist/services/venue-service/src/main.js`. The default multi-process runner filters out the other service database URLs. Rerun `npm run generate` after an install or any schema change.

## API map

Browser requests go through the loopback gateway on port 4000 under `/api/v1`. Authenticate with a bearer token. The service derives the organization, event, role and actor from a signed local session. Each service exposes local `/docs`, `/docs-json` and `/health` on its own port. The health check reports process liveness. It does not probe all dependencies. Service routes beginning with `/internal` are outside the public route table.

| Service | Port | Methods and paths | Access and rules |
|---|---|---|---|
| registration-service | 4005 | GET and POST /registrations, DELETE /registrations/:id | Visitors see their own opaque pass and their list/count covers only their own active reservations. Staff and organizers get all active reservations without QR values. Cancellation requires ownership or management and a completed exit; a stale lease left by an interrupted check-in is reconciled with checkin's private hold record. |
| checkin-service | 4006 | GET and POST /checkins | Staff and organizers. Send pass, scanId UUID and action. Include zoneId exactly for zone-enter and zone-exit. Entry and exit use entry and exit. Duplicate scans return 409. Exposes internal holds/usage queries to trusted services only. |
| venue-service | 4007 | GET and POST /venues, GET, PATCH and DELETE /venues/:id, POST /venues/booths, GET, PATCH and DELETE /venues/booths/:id, DELETE /venues/booths/:id/assignment | Organizers create, rename, resize and delete halls. PATCH accepts name and/or capacity. Booth fields are hallId, label and optional projectId. |
| crowd-service | 4008 | GET /crowd, POST and DELETE /crowd/queue | Explicit zone events drive occupancy; event exit and cancellation also clear the visitor's waiting spot. Visitors join with zoneId; one active queue spot and one hall membership per visitor, and entering any hall consumes the queue spot. Busy starts at 75% and full at capacity. |
| judging-service | 4011 | GET /judging, POST /judging/assignments, POST /judging/evaluations | Assign with projectId and judgeId. Only that judge can send assignmentId, scores and an optional comment. Closing is idempotent and freezes assignments/evaluations. |
| awards-service | 4012 | GET /awards, POST /awards/publish | A provisional result is private to organizers. Publish with approved set to true. At least one assignment must exist and all assignments must be scored. Concurrent or repeated publication returns 409 with `ALREADY_PUBLISHED`; retrying after an interruption between close and publication succeeds. |
| notification-service | 4013 | GET /notifications, PATCH /notifications/:id/read | Personal booking and visit notices. Event publication and results are event-wide. Read state is per recipient. |
| analytics-service | 4014 | GET /analytics | Organizer metrics cover active registrations, distinct arrivals by registration, visitors inside, exits, evaluations and evaluated projects. |

GET lists for passes, scans and notifications use one-based page numbers with 30 rows per page. The demo inbox displays the latest page. Scope-limited lists for halls, judging and standings currently return the whole event. The admin role shares organizer actions in this prototype.

## Hall updates and deletion

Updates and deletions are scoped to the signed event and organization. Reducing capacity below actual active check-ins returns 409. Deletion returns 409 for active visitors, waiting visitors, or assigned booths. Release assigned booths first. Unassigned booths and the hall are deleted together in the venue database transaction; historical scan records are retained. Check-in and Crowd expose private usage counts via authenticated internal service calls. No cross-database queries or migration are required. The single local gateway rejects conflicting simultaneous hall edits/deletions vs. scans, queue changes and booth writes for the same event. This in-process guard assumes all client writes use this gateway; it is not a distributed lock for multiple gateway replicas, direct service writes, or interrupted upstream requests. Production concurrency would need a durable lifecycle/coordination protocol.

## Booth management

- `POST /venues/booths` accepts hallId, label, optional projectId and optional createOnly=true. The UI sends createOnly=true so a duplicate label returns 409; clients omitting it keep the original create-or-assign behavior. Labels are normalized to uppercase and unique across the event.
- `GET /venues/booths/:id` returns the scoped booth (id, hallId, label, projectId). Hall lists include their booths.
- `PATCH /venues/booths/:id` accepts label and/or projectId. A null projectId releases the assignment; a UUID reassigns it atomically. A project can only have one booth in an event, enforced by the existing database unique index. A project must belong to the event's signed catalog.
- `DELETE /venues/booths/:id` permanently removes an unassigned booth. An assigned booth returns 409 BOOTH_ASSIGNED until the assignment is released. The delete condition is checked atomically by the database, including during a concurrent assignment. Unknown or out-of-scope IDs return 404 for the new booth endpoints.
- Only Organizer/Admin can create, edit, allocate or delete. The UI exposes these controls to Organizer in the existing demo, with English/Arabic and existing async feedback. Booths remain in their original hall. Hall moves and the real Exhibitors catalog are outside this patch. No Prisma schema changes or migrations.

## Rules and data flow

- Registration holds the capacity lock in PostgreSQL and has a partial unique index for active reservations. QR values are derived from an unpredictable reservation identifier and a local secret. The database stores only the digest. Avoid logging or sharing pass codes.
- Check-in owns visit state. A successful entry requests a reservation lease to block cancellation. Matching exit messages clear the lease idempotently. An automatic zone exit accompanies an event exit if needed. A crash between a successful lease request and the local commit can leave a lease pending: retrying entry can replace it, and cancellation asks check-in (`GET /internal/holds/:registrationId`) whether the lease still has an inside visit before clearing a stale one. The integration suite covers this reconciliation path; a true mid-transaction crash fault injection is still recommended before a real event.
- Crowd consumes `visitor.zone_entered`, `visitor.zone_exited`, `visitor.checked_out` and `registration.cancelled` (see `packages/shared-contracts/src/index.ts`). Event exit, cancellation and entry to any hall release the visitor's waiting spot, so a hall can never stay blocked by a phantom queue entry. Duplicate/replayed messages are ignored through the transactional inbox and revision guard.
- Judging uses integer scores from 0 to 10 for innovation, technical execution, presentation and impact, with weights of 30%, 40%, 20% and 10%. Awards compares unrounded means. Equal scores share a rank, for example 1, 1, 3. Publication freezes judging and pulls the complete scored assignments over private HTTP to avoid broker lag. Closing is idempotent, so retrying publication after an interruption between close and publication succeeds; a concurrent duplicate publication returns `ALREADY_PUBLISHED`. Events without any scored assignment cannot be published (`EVALUATIONS_PENDING`). Projects without assignments are omitted from rankings.
- Analytics counts current `inside` visitors only among active reservations; a cancelled reservation whose `checked_out` message is delayed can never inflate occupancy. In-app notifications are scoped to the recipient or broadcast (`visitorId: null` for `awards.published` and `event.published`), and read state is per user.
- The shared contracts folder holds the service map and event envelope (including the crowd subscriptions to check-out and cancellation events). Shared transport handles validation, JWT verification, HTTP timeouts, Swagger and AMQP. Each service owns its own Prisma client, schema, initial migration and business logic. A local PostgreSQL cluster hosts eight databases with separate credentials.
- An outbox commits with writes. The RabbitMQ path uses publisher confirms, durable subscriber queues, acknowledgements after processing, three retries and a dead-letter queue. The event exchange is orquestra.v1. Inspect the subscriptions in packages/shared-contracts/src/index.ts. Consumers use a transactional inbox or an idempotent update with the matching lease ID. Visit revisions protect counters from old messages. Restart the runner after a broker disconnect. Pending outbox records are replayed on startup.
- Socket.IO sends only a change signal to the matching event room. The client refetches the scoped view. A manual refresh is available if the socket disconnects. The local runner issues private demo links. The session expires after three hours. The entire link grants the four sample roles, so keep it private.

## Team handoff

| Owner | Needed input | Joint check |
|---|---|---|
| Mohamed Salah | Auth issuer and verification keys, organization membership, event permission and approved judge IDs | Reject a valid user from another organization. Remove the local-session route and local signing before deployment. |
| Omar Madani | Published event status, registration window policy, fixed reservation capacity and event.published data | Verify concurrent final-seat reservations and the unpublished event path against Events. |
| Mazen Waleed | Published project catalog scoped by event and organization | Refuse pending projects for both booth allocation and evaluation. |
| Integration owner | Review shared files and the contract map with the team | Preserve the other six routes, test real broker redelivery, switch the main workspace to authenticated queries and review before merging to dev. |

The fixture uses synthetic UUIDs and a signed snapshot of the event and projects. Its signing key, pass secret and database credentials are generated locally. Do not deploy this demo issuer. Host only on loopback. Do not commit .orquestra, generated clients, node_modules, dist or .next. This build does not configure SMTP, a camera decoder, cross-service reconciliation jobs or production hosting.

