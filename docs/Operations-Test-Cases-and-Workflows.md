# Orquestra — Operations Test Cases & Workflows

**Scope:** Salah execution plan — S-01 baseline, S-02 review/completion of the four operations packages (8 services), S-03 verification & delivery.
**Branch:** `dev` (all commits pushed to `dev` only).
**Baseline before this task:** `73efe65` (contained Hotfix 006 hall CRUD + Hotfix 007 booth CRUD, 143 integration checks).
**Delivered after this task:** see commit list at the bottom of this file.

> This document lists the workflows, automated test cases, manual browser test cases, fixed defects, acceptance traceability and known limitations so the operations demo can be checked for regressions quickly.

---

## 1. Scope & service ownership mapping

| Package | Services | Ports | Own database(s) | Gateway prefix |
|---|---|---|---|---|
| Attendance | `registration-service`, `checkin-service` | 4005, 4006 | `registration_db`, `checkin_db` | `/registrations`, `/checkins` |
| Venue Operations | `venue-service`, `crowd-service` | 4007, 4008 | `venue_db`, `crowd_db` | `/venues`, `/crowd` |
| Evaluation | `judging-service`, `awards-service` | 4011, 4012 | `judging_db`, `awards_db` | `/judging`, `/awards` |
| Communication | `notification-service`, `analytics-service` | 4013, 4014 | `notification_db`, `analytics_db` | `/notifications`, `/analytics` |

Shared infrastructure (not counted as services): API Gateway (`:4000`), `packages/shared-contracts`, `packages/transport`, root tools (`tools/*.mjs`), frontend (`:3000`).

Other owners (not modified): Omar (Event Planning), Mazen (Exhibitions — `exhibitor-service` `:4009`, `recommendation-service` `:4010`), Amr now owns Identity (`auth-service`, `organizations-service` — not present on `dev` yet).

Every service accesses only its own database; cross-service references use JWT scope IDs, REST calls or RabbitMQ/in-process events. No cross-database queries or migrations were added.

---

## 2. Environment & exact verification commands

Run from the repository root on Windows PowerShell (Node 24+, npm, embedded PostgreSQL via `embedded-postgres`):

| Command | What it does | Last result |
|---|---|---|
| `npm ci` | Installs workspace dependencies from the root lockfile | pass |
| `npm run demo` | Builds frontend + TypeScript, starts embedded PostgreSQL (`:55432`), gateway (`:4000`), eight services in one process with in-process event delivery, frontend `:3000`; prints the private operations link | pass |
| `npm run verify` | Stops nothing itself — **stop any demo first** — then starts the stack, enables duplicate message delivery (`DUPLICATE_TEST=1`) and runs `tools/integration.mjs` against isolated synthetic event IDs | **PASS — 192 integration checks** (143 before this task) |
| `npm test` | Root TypeScript build (`tsc -p tsconfig.json`) + Jest unit/HTTP tests (`--runInBand`) | **11/11 tests passed** (9 before this task) |
| `npm --prefix frontend test` | Node test runner for pure frontend model/locale tests | **6/6 passed** |
| `npm --prefix frontend run typecheck` | Strict frontend TypeScript check | pass |
| `npm --prefix frontend run build` | Next.js production build | pass |
| `node tools/neon-operations.mjs check` | Checks saved Neon dev credentials | **blocked:** `STOP registration configuration - Missing registration. Run connect first.` (no Neon credentials configured in this environment) |

Useful extras:

- `npm run demo -- --fresh` — new synthetic demo event fixture without deleting old data.
- Demo data persists in `%LOCALAPPDATA%\.orquestra-local\<hash>\postgres`; local configuration in `.orquestra/` (gitignored, local-only).
- The `/operations` link is private/local; never commit or share it. The key is regenerated on every `npm run demo`.

---

## 3. End-to-end workflows (manual)

### W1 — Organizer: Hall & Booth CRUD (Venue Operations)

**Where:** `http://localhost:3000/workspace/venues` (live workspace screen, same Venue component as `/operations`) or the `/operations` private link → **Floor plan**.

1. **Create hall** — fill Hall name + Capacity → `Add hall`.
   - Expected: `201`, card appears; duplicate name (case/whitespace-insensitive) → `409 ALREADY_EXISTS`; capacity `0/negative/missing` → `400 INVALID_INPUT`; Visitor/Staff → `403 ROLE_FORBIDDEN`.
2. **Edit hall directly on the card** — click `Edit hall <name>` on the hall card, change name/capacity → `Save changes`.
   - Expected: card updates (name/capacity/occupancy label); capacity below current occupancy → `409 CAPACITY_BELOW_OCCUPANCY`; renaming to another hall's name → `409 ALREADY_EXISTS`; blank/invalid capacity → `400`.
3. **Delete hall** — click `Delete hall <name>` → confirm `Confirm deletion`.
   - Expected: removed from halls and crowd; unassigned booths removed with it (`removedBooths`); active visitors → `409 HALL_OCCUPIED`; waiting queue → `409 HALL_HAS_QUEUE`; assigned booths → `409 HALL_HAS_ASSIGNMENTS`. Delete buttons are disabled and the reason is displayed.
4. **Create booth** — select hall → `Add booth` → label + optional project → `Create booth`.
   - Expected: label uppercased; duplicate label in event → `409`; invalid reference (spaces/symbols) → `400`; invalid project (not in signed catalog) → `400 UNKNOWN_PROJECT`.
5. **Edit/release/delete booth** — per-booth `Edit / Release / Delete`.
   - Expected: assigning a project already assigned elsewhere → `409`; deleting an assigned booth → `409 BOOTH_ASSIGNED`; `Release` clears assignment and allows delete; unknown/out-of-scope booth → `404 UNKNOWN_BOOTH`.
6. **Live refresh** — the screen shows `Live` (Socket.IO connected) and a `Refresh` button.
   - Expected: a queue join / check-in by another role updates hall counts within ~120 ms without reload; when Socket.IO is unavailable the badge shows `Manual` and Refresh works.

### W2 — Visitor: reservation, pass, cancellation, queue

1. As Visitor open **My pass** (or `/operations` → Visitor): reserve a place.
   - Expected: `201` with unique pass; second reservation same event → `409 ALREADY_REGISTERED`; event full → `409 EVENT_FULL`; draft/unpublished/capacity ≤ 0 → `409 REGISTRATION_CLOSED`.
2. List reservations: `GET /api/v1/registrations`.
   - Expected: Visitor only sees own pass and own `count`; Staff/Organizer see all active reservations without QR/pass values.
3. Cancel: `DELETE /api/v1/registrations/:id`.
   - Expected: allowed only for owner/Organizer/Admin of the event; while checked in → `409 CHECK_OUT_FIRST`; after exited → `200`; cancelled pass fails verification (`INVALID_PASS`); another visitor → `403 PASS_UNAVAILABLE`.
4. Queue: `POST /api/v1/crowd/queue {zoneId}` / `DELETE /api/v1/crowd/queue`.
   - Expected: joins one hall queue; while currently inside any hall → `409 ALREADY_IN_HALL`; already queued anywhere → `409 ALREADY_QUEUED`; entering any hall (zone-enter) removes the waiting spot; event exit or cancellation removes it too; hall delete blocked while waiting.

### W3 — Staff: check-in, zone moves, check-out

1. Scan **event entry** with pass + fresh `scanId` UUID.
   - Expected: `201`; duplicate same `scanId` or second entry → `409 DUPLICATE_SCAN` / `409 ALREADY_INSIDE`; invalid/cancelled pass → `409 INVALID_PASS`; non-Staff/Organizer/Admin → `403 ROLE_FORBIDDEN`; wrong event token → `409 INVALID_PASS`.
2. Zone entry: `zone-enter` + hall `zoneId`.
   - Expected: `201`; requires prior event entry (`ENTRY_REQUIRED`); entering while already in another hall → `409 LEAVE_ZONE_FIRST`; hall at capacity → `409 HALL_FULL`; removes visitor from that hall's queue.
3. Zone exit: `zone-exit` + hall `zoneId`.
   - Expected: `201`; wrong/no current zone → `409 WRONG_ZONE`; occupancy decreases; duplicate/replayed events ignored (inbox + revision guard).
4. Event exit: `exit`.
   - Expected: `201`; inside=false, zoneId=null; automatic zone exit accompanies it (occupancy frees); lease cleared so pass can be cancelled; queue spot cleared.
5. Event entry alone: no zone event emitted → hall occupancy stays unchanged (verified by fresh-event integration checks).
6. Cancellation during an active visit is refused (`CHECK_OUT_FIRST`).
7. **Interrupted check-in recovery:** if a lease was acquired in Registration but Check-in never committed an inside visit (simulated with `POST :4005/internal/entry` directly), Visitor cancellation asks Check-in's `GET /internal/holds/:registrationId`; if no active visit holds the lease, the stale lease is cleared and cancellation succeeds (`200`); the pass then fails entry (`INVALID_PASS`). Retrying entry with an active visit still replaces the lease safely. `hold()` takes the same per-event advisory lock as the check-in scan transaction, so a cancellation racing an in-flight entry waits for the visit to commit/roll back and can never cancel a visitor who is actually inside; any active inside visit blocks cancellation (`CHECK_OUT_FIRST`) regardless of the lease id.

### W4 — Judge & Awards: scoring, freeze, publication

1. Organizer assigns judge: `POST /api/v1/judging/assignments {projectId, judgeId}`.
   - Expected: both must come from signed event claims (`400 UNKNOWN_PROJECT_OR_JUDGE`); duplicate assignment same project+judge → `409`; after judging closes → `409 JUDGING_CLOSED`.
2. Judge lists own assignments (`GET /judging`) and submits `POST /judging/evaluations {assignmentId, scores:[i,t,p,m], comment?}`.
   - Expected: only the assigned judge (`403 NOT_ASSIGNED` otherwise); exactly four integers 0–10 (`400 INVALID_SCORE`); weights 30/40/20/10 (9,8,8,9 → 84); duplicate evaluation → `409`; after close/publish → `409 JUDGING_CLOSED`; updates impossible (no update route).
3. Standings: `GET /awards`.
   - Expected: before publication only Organizer/Admin receive provisional items; Visitors get `403 ROLE_FORBIDDEN`; after publication every event role sees the frozen standings.
4. Publish: `POST /awards/publish {approved:true}`.
   - Expected: `approved:false` → `400 APPROVAL_REQUIRED`; any unscored assignment → `409 EVALUATIONS_PENDING`; no assignments → `409 EVALUATIONS_PENDING`; success freezes judging and stores publication + `awards.published` outbox event.
5. **Retry after interruption:** if judging was closed but awards publication didn't commit (internal close called first), retrying publish succeeds because close is idempotent; **concurrent publish** produces one `201` and one `409 ALREADY_PUBLISHED`; sequential repeat returns `409 ALREADY_PUBLISHED`.
6. Ties: equal unrounded means share rank and the next rank skips (e.g. 1, 1, 3); deterministic tiebreak by project id.

### W5 — Notifications & Analytics

1. Visitor books a pass → gets a personal `registration.confirmed` inbox item only for themselves.
2. Other Visitor reading/listing it → `403 NOTICE_UNAVAILABLE` / item not listed.
3. Organizer publishes results → `awards.published` broadcast notice visible to every role in that event; read state is per user.
4. Duplicate message delivery (enabled by `npm run verify` via `DUPLICATE_TEST=1`) does not duplicate notices, marks, or attendance counters.
5. Analytics (`GET /analytics`, Organizer/Admin only):
   - `registered` = active reservations; `inside` = active reservations currently inside; `arrived` = reservations that ever entered; `exited = arrived − inside`; `evaluations`, `evaluatedProjects` from evaluation marks.
   - Cancel-before-checkout retry ordering: cancelled reservation with delayed `checked_out` never counts as inside (`registered 0, inside 0, arrived 1, exited 1`).
   - Visitor token → `403 ROLE_FORBIDDEN`; missing/invalid token → `401`.

### W6 — Live updates & fallback refresh

1. `/operations` page: successful Socket.IO connection shows `Live`; any successful write (`POST/PATCH/DELETE`) through the gateway emits `changed` to the room `organizationId:eventId`; clients in the same room refetch after a 120 ms debounce; other organizations/events receive nothing; socket disconnects are forced at token expiry.
2. `/workspace/venues` screen: same pattern — `Live/Manual` indicator + `Refresh` button; write-vs-socket refresh is serialized with `rev`/`writeLock`/deferred refresh; a failed manual refresh shows feedback, a failed background socket refresh does not break a loaded screen.
3. Fallback: if Socket.IO cannot load, the badge shows `Manual`; the Refresh button always reloads crowd+venues data; killing/restarting the service recovers on manual refresh.

### W7 — Cross-cutting authorization & isolation

- Gateway authenticates every `/api/v1/*` call via HS256 JWT (`issuer: orquestra-local`, `audience: orquestra-ops`, UUID scope, role whitelist) and forwards identity; services re-check roles/scope.
- Internal routes (`/internal/*`) require both a valid bearer token and the shared `x-ops-internal: INTERNAL_KEY` header; they are excluded from Swagger (`/docs-json`).
- Every list/detail/mutation is scoped by `organizationId` + `eventId`; another event's organizer/admin/staff cannot read or change this event's data.
- Health `GET /health` is public; `/docs` & `/docs-json` available on each service.

---

## 4. Automated test inventory

### 4.1 Root unit/HTTP tests — `tests/operations.test.ts` (11 tests, `npm test`)

| # | Test | Verifies |
|---|---|---|
| U-01 | `score uses 30 / 40 / 20 / 10` | `weighted([9,8,8,9]) === 84` |
| U-02 | `incomplete and invalid scores fail` | wrong length, out of 0–10, non-integer, negative scores throw |
| U-03 | `ranking uses the mean and skips ranks after a tie` | duplicate evaluations averaged; ranks 1, 1, 3; rounding |
| U-04 | `repeated entry and invalid exits fail` | `transition` rejects double entry, exit without entry, wrong zone exit |
| U-05 | `event exit clears any active zone` | `transition(true, "a", "exit")` → `{inside:false, zoneId:null}` |
| U-06 | `crowd levels respect exact capacity` | normal < 75%, busy ≥ 75%, full = 100% |
| U-07 | `broker checks producer, route and payload` | event envelope parse validates topic, producer, required UUID fields |
| U-08 | `expired and unsigned sessions cannot access data` | `authenticate` rejects bad signature and expired token |
| U-09 | `HTTP guard and DTO reject forged roles and unknown scan fields` | real Nest guard/pipe/filter: header role spoof → 401; unknown DTO field → 400 |
| U-10 | `analytics counts only active reservations as inside and ignores duplicate deliveries` | cancelled-before-checkout row not counted inside; duplicate check-in / evaluation not double counted; Visitor denied |
| U-11 | `notifications scope inbox per visitor, keep broadcast read-state per user, and dedupe deliveries` | personal vs broadcast visibility, per-user read state, cross-user read forbidden, duplicate message ignored, `event.published` broadcast |

### 4.2 Frontend tests — `frontend/tests/*.test.mjs` (6 tests, `npm --prefix frontend test`)

| # | Test | Verifies |
|---|---|---|
| F-01 | Arabic covers role/category/status presentation without mutating canonical data | locale translation dictionary |
| F-02 | translations preserve unknown content and handle demo feedback | fallback/translation normalization |
| F-03 | weighted scores and schedule conflicts | demo model pure rules |
| F-04 | registration uniqueness and published event requirement | demo model pure rules |
| F-05 | scan transitions and occupancy | demo model pure rules |
| F-06 | ranking includes only scored, published projects | demo model pure rules |

### 4.3 Integration suite — `tools/integration.mjs` (192 checks, `npm run verify`)

`npm run verify` runs the real gateway + 8 Nest services against isolated PostgreSQL databases with in-process event delivery and **every message delivered twice** (`DUPLICATE_TEST=1`). Each `request(...)` assertion increments the check counter; below is the full behavioral coverage grouped by package, including the regression cases added by this task.

#### Cross-cutting / gateway / platform

| Case | Scenario / input | Expected |
|---|---|---|
| X-01 | `GET /analytics` with forged token `"fake"` | `401` |
| X-02 | `GET /analytics` as Visitor | `403 ROLE_FORBIDDEN` |
| X-03 | `POST /internal/close` through public gateway | `404` (internal routes not exposed via gateway) |
| X-04 | `POST /venues` as Visitor | `403` |
| X-05 | Cross-event staff token scanning a pass from another event | `409 INVALID_PASS` |
| X-06 | For each of 8 services: `GET /health` | `200` |
| X-07 | For each of 8 services: `GET /docs-json` | has >1 paths and no `/internal/*` paths |
| X-08 | Invalid/expired JWT (unit U-08/U-09) | rejected before controller |

#### Attendance — registration & check-in

| Case | Scenario / input | Expected |
|---|---|---|
| ATT-01 | Two Visitors reserve the last seat concurrently (capacity 1 event) | statuses sorted `[201, 409]`, no oversell |
| ATT-02 | Reserve in unpublished (`published:false`) event | `409 REGISTRATION_CLOSED` |
| ATT-03 | Same Visitor reserves twice | `409 ALREADY_REGISTERED` |
| ATT-04 | Visitor pass returned to owner; absent from Staff/Organizer list | pass only in Visitor response; admin list has no pass |
| ATT-05 | **NEW** Visitor list/count scoping: after two Visitors reserve | each Visitor `count === 1` with only own reservation; Organizer `count === 2` |
| ATT-06 | Visitor cancels someone else's reservation | `403` |
| ATT-07 | Zone-enter before event entry | `409 ENTRY_REQUIRED` (no occupancy change) |
| ATT-08 | Event entry with fresh `scanId`, then same `scanId` again, then another entry | first `201`; repeats `409` (`DUPLICATE_SCAN` / `ALREADY_INSIDE`) |
| ATT-09 | Cancel while checked in | `409 CHECK_OUT_FIRST` (code asserted, **NEW**) |
| ATT-10 | Zone-enter while already inside a zone | `409 LEAVE_ZONE_FIRST` |
| ATT-11 | Event exit clears zone automatically; Occupancy returns to 0 | `201`; crowd occupied 0; checkout flag updated |
| ATT-12 | Cancelled pass used for entry | `409 INVALID_PASS` |
| ATT-13 | **NEW** Dangling lease reconciliation: internal `/internal/entry` sets a lease without a check-in visit → Visitor cancels | cancel `200`, list count 0, pass entry `409 INVALID_PASS` |
| ATT-14 | Lease cleared on normal exit; cancel then works | `200` |
| ATT-15 | Duplicate `visitor.checked_out`/events | ignored via inbox + lease matching |

#### Venue Operations — venue & crowd

| Case | Scenario / input | Expected |
|---|---|---|
| VEN-01 | Organizer creates hall (name/Capacity) | `201`, fields returned |
| VEN-02 | Duplicate hall name (case/whitespace-insensitive) | `409` |
| VEN-03 | Rename + resize hall | `200`, updated values |
| VEN-04 | PATCH invalid: capacity `0`, `null`, empty body | `400 INVALID_INPUT` |
| VEN-05 | PATCH/DELETE as Visitor; cross-event Organizer | `403` / `400 UNKNOWN_HALL` |
| VEN-06 | Booth CRUD: create `b-01` (uppercased `B-01`), duplicate label, bad ref, invalid `createOnly`, empty patch, invalid label, unknown project | `201` / `409` / `400` as applicable |
| VEN-07 | Assign project to booth; assign same project to second booth; reassign booth | `200`; second assignment `409` (one booth per project); reassign `200` |
| VEN-08 | Delete assigned booth | `409 BOOTH_ASSIGNED`; release assignment then delete succeeds |
| VEN-09 | Race: assign project vs delete booth concurrently | never both 200; one succeeds and state stays consistent |
| VEN-10 | `POST /venues/booths` with existing label + project (legacy allocate path) | assigns free booth |
| VEN-11 | Delete hall with assigned booth / waiting queue / occupants / capacity below occupancy | `409 HALL_HAS_ASSIGNMENTS` / `HALL_HAS_QUEUE` / `HALL_OCCUPIED` / `CAPACITY_BELOW_OCCUPANCY` |
| VEN-12 | Delete free hall with one unassigned booth | `200 removedBooths:1`; gone from halls & crowd; `GET /venues/:id` → `400 UNKNOWN_HALL` |
| VEN-13 | Race: delete hall vs queue join concurrently | never both succeed; cleanup consistent |
| VEN-14 | Zone entry removes visitor's queue record (same hall) | waiting 0, occupied 1, level `full` at capacity 1 |
| VEN-15 | Event exit clears occupancy and auto zone exit | occupied returns 0 |
| VEN-16 | **NEW** Queue cleared on event exit without any zone visit | waiting becomes 0; hall deletable |
| VEN-17 | **NEW** Queue cleared on cancellation | waiting becomes 0 |
| VEN-18 | **NEW** Visitor inside hall A / hall B cannot join another hall's queue | `409 ALREADY_IN_HALL` |
| VEN-19 | **NEW** Visitor already queued cannot join another queue | `409 ALREADY_QUEUED` |
| VEN-20 | **NEW** Zone entry to hall B clears a queue spot for hall A | hall A waiting 0 |
| VEN-21 | **NEW** Workspace & operations UI error copy for `ALREADY_QUEUED`, `ALREADY_EXISTS`, `ALREADY_PUBLISHED`, `ROLE_FORBIDDEN` (bilingual) | feedback dock shows actionable message; typecheck/build pass |
| VEN-22 | **NEW** Concurrent duplicate queue joins (two simultaneous `POST /crowd/queue` same visitor) | one `201`, one `409 ALREADY_QUEUED` (visitor advisory lock + P2002 mapping) |
| VEN-23 | **NEW** Delayed `checked_out`/`zone_exited` events cannot delete a newer queue spot | queue cleanup only removes rows with `joinedAt <= event.occurredAt`; covered by queue-cleared-on-zone-entry & duplicate-queue flows |

#### Evaluation — judging & awards

| Case | Scenario / input | Expected |
|---|---|---|
| EVA-01 | Assign with project/judge IDs outside signed claims | `400 UNKNOWN_PROJECT_OR_JUDGE` |
| EVA-02 | Assign same judge to same project twice | `409` (unique constraint) |
| EVA-03 | Scores array wrong length / out of 0–10 / non-integer | `400 INVALID_SCORE` |
| EVA-04 | Judge not assigned to assignment submits score | `403 NOT_ASSIGNED` |
| EVA-05 | Assigned judge submits valid distinct scores (9,8,8,9) | `201` total 84 |
| EVA-06 | Same judge submits same assignment again | `409` duplicate evaluation |
| EVA-07 | Provisional `GET /awards` as Visitor before publication | `403 ROLE_FORBIDDEN` |
| EVA-08 | Publish before all assignments scored | `409 EVALUATIONS_PENDING` |
| EVA-09 | Publish with `approved:false` | `400 APPROVAL_REQUIRED` |
| EVA-10 | Publish approved with two tied scored projects | `201`, ranks `[[1,84],[1,84]]`; visitor sees published standings |
| EVA-11 | Publish a second time sequentially | `409 ALREADY_PUBLISHED` |
| EVA-12 | Assign new judge/project after publication | `409 JUDGING_CLOSED` |
| EVA-13 | **NEW** Concurrent publish race (two simultaneous `approved:true`) | one `201`, one `409` with code `ALREADY_PUBLISHED` (not `ALREADY_EXISTS`); published board correct |
| EVA-14 | **NEW** Interruption retry: internal close succeeds first, then judge resubmits / organizer assigns → both `409 JUDGING_CLOSED`; then publish retry → `201` score 70 |
| EVA-15 | **NEW** Event with zero assignments publishes | `409 EVALUATIONS_PENDING` |
| EVA-16 | Duplicate `evaluation.submitted` message (DUPLICATE_TEST) | evaluation count stays 1 per evaluation (idempotent inbox + skipDuplicates) |

#### Communication — notifications & analytics

| Case | Scenario / input | Expected |
|---|---|---|
| COM-01 | Visitor notifications contain exactly one `registration.confirmed` for their booking | count 1 |
| COM-02 | Other Visitor PATCHes a personal notification as read | `403` |
| COM-03 | Owner PATCHes personal notification as read | `200`, `read:true` for owner |
| COM-04 | `awards.published` broadcast visible to Visitor, read-state per user (integration + unit U-11) | visitor receives after publish |
| COM-05 | `GET /analytics` after attendance flow | `registered:2, inside:2, arrived:2` then after exits/cancel `registered:1, inside:0, arrived:2`, `exited = arrived - inside` |
| COM-06 | Duplicate event delivery (every message twice) | notifications and counters not duplicated |
| COM-07 | **NEW** Cancelled-before-checkout analytics (unit U-10) | `registered:0, inside:0, arrived:1, exited:1` |
| COM-08 | **NEW** Personal vs broadcast inbox visibility + cross-user read forbidden + per-user read state (unit U-11) | scoped correctly |
| COM-09 | **NEW** `event.published` broadcast notice accepted and visible | visible to event visitor, no producer needed in ops demo |
| COM-10 | Live updates & fallback refresh (manual checklist §5; existing socket pattern) | `Live` indicator, refresh on `changed`, manual Refresh fallback |

#### Duplicate delivery & idempotency

- `npm run verify` sets `DUPLICATE_TEST=1`: `tools/test-bus.mjs` invokes every consumer handler twice per message. All 192 checks pass with that flag on.
- Consumers claim `Inbox(messageId)` in the same transaction as their write (`notification`, `analytics`, `awards`, `crowd`); checkin/registration outboxes clear only after successful publish.

---

## 5. Manual browser test checklist

Start `npm run demo`, open the printed link `http://localhost:3000/operations#<key>` (keep private) and `http://localhost:3000/workspace/venues`.

| # | Steps | Expected |
|---|---|---|
| M-01 | `/workspace/venues` as **Organizer**: `Live` badge + Refresh button visible | Live; halls cards each carry `Edit hall <name>` / `Delete hall <name>` |
| M-02 | Create hall "QA Hall" cap 5 | Card appears (`0 / 5`), Saved toast |
| M-03 | Edit hall via its card: rename "QA Hall 2", capacity 8 | Card updates `0 / 8`, Saved toast |
| M-04 | Delete hall via its card → confirm | Removed, Saved toast |
| M-05 | Create booth `W-01` in a hall; edit label/project; release; delete with confirmation | All mutations reflected; assigned delete disabled |
| M-06 | Live update: as Visitor (via `/api/v1/crowd/queue` or operations page Visitor), join that hall's queue while Organizer stays on `/workspace/venues` | Hall card waiting count updates without reload; leaving queue restores 0 |
| M-07 | Live occupancy: Visitor reserve → Staff Event entry → Zone entry | Hall card shows occupancy `1 / 5`, hall occupancy stats update without reload |
| M-08 | Staff Event exit | Occupancy returns `0 / 5`; queue cleaned |
| M-09 | Switch Preview as **Visitor** on `/workspace/venues` | no Edit/Delete/Create controls; floor plan + `Join queue` when applicable |
| M-10 | Socket fallback: stop/restart `npm run demo` or block `socket.io.js` request in DevTools | Badge shows `Manual`; Refresh button still reloads data; no crash/error screen with stale data |
| M-11 | `/operations` private link as Organizer | Floor plan shows same hall/booth CRUD with per-hall Edit/Delete, live updates |
| M-12 | `/operations` as Visitor: book pass, copy pass, notification appears | pass + `registration.confirmed` notice |
| M-13 | `/operations` as Staff: entry scan, duplicate scan rejected, zone entry, exit | errors surface (`ALREADY_INSIDE`, `DUPLICATE_SCAN` etc.), hall occupancy changes |
| M-14 | `/operations` as Organizer/Judge: assign judge → judge scores 9,8,8,9 → Organizer publishes | 84/100, visitor sees published result & `awards.published` notification; further judging rejected |
| M-15 | Arabic/English toggle on `/workspace/venues` and `/operations` | strings/RTL render; new error messages translated |
| M-16 | Reduce motion enabled + keyboard-only navigation | controls focusable, live status announced via `role=status`, no motion dependence |

---

## 6. Defects found & fixed in this execution

| ID | Package | Severity | Symptom (before) | Fix | Files | Regression test |
|---|---|---|---|---|---|---|
| FIX-01 | Attendance | Medium | A lease acquired in Registration without a committed Check-in visit (interrupted check-in) blocked cancellation forever with `CHECK_OUT_FIRST` | Registration `cancel` asks Check-in `GET /internal/holds/:registrationId`; `hold()` takes the same per-event advisory lock as the check-in scan transaction so an in-flight entry is never mistaken for stale; any active inside visit blocks cancellation, otherwise the stale lease is cleared atomically and cancel succeeds | `services/registration-service/src/feature.ts`, `services/checkin-service/src/feature.ts`, `services/checkin-service/src/main.ts` | ATT-13 integration; ATT-09 code assertion |
| FIX-02 | Attendance | Low | `GET /registrations` returned event-wide `count` to Visitors while items were scoped to them | Visitor filter applied to the shared `where` used by both count and query | `services/registration-service/src/feature.ts` | ATT-05 integration |
| FIX-03 | Venue Operations | Medium | Event exit or cancellation left the visitor in a hall queue (`waiting=1`), permanently blocking hall deletion with `HALL_HAS_QUEUE`; a delayed exit/cancel event could also delete a newer queue spot | Crowd now subscribes to `visitor.checked_out` and `registration.cancelled`; checkout/cancel clears waiting rows created before the event (`joinedAt <= occurredAt`) and zone occupancy; visitor advisory lock serializes with joins; shared contracts updated | `packages/shared-contracts/src/index.ts`, `services/crowd-service/src/feature.ts` | VEN-16, VEN-17, VEN-23 integration |
| FIX-04 | Venue Operations | Low | Queue/membership checks only looked at the same hall: a visitor inside one hall could queue for another, multiple queues allowed, zone entry only cleared the same hall's queue; concurrent duplicate joins hit `ALREADY_EXISTS` | `join` runs in a transaction under a visitor advisory lock, rejects any active zone membership (`ALREADY_IN_HALL`) or existing queue (`ALREADY_QUEUED`), maps P2002 to `ALREADY_QUEUED`; zone entry clears the visitor's single waiting spot (`joinedAt <= occurredAt`) | `services/crowd-service/src/feature.ts` | VEN-18, VEN-19, VEN-20, VEN-22 integration |
| FIX-05 | Venue Operations (UI) | Low | `/workspace/venues` and `/operations` showed a generic error for duplicate records/forbidden role/already-published results | Added bilingual `ALREADY_QUEUED`, `ALREADY_EXISTS`, `ALREADY_PUBLISHED`, `ROLE_FORBIDDEN` messages | `frontend/features/venues-live.tsx`, `frontend/app/operations/page.tsx` | typecheck/build; manual M-15 |
| FIX-06 | Evaluation | Low | Concurrent double publish returned `409 ALREADY_EXISTS` instead of `ALREADY_PUBLISHED` | Publication `P2002` unique conflict mapped to `ConflictException("ALREADY_PUBLISHED")` | `services/awards-service/src/feature.ts` | EVA-13 integration |
| FIX-07 | Communication | Medium | Analytics counted cancelled reservations as currently `inside` when cancellation overtook a delayed check-out | `inside` count now requires `active: true` | `services/analytics-service/src/feature.ts` | COM-07 / unit U-10 |
| FIX-08 | Evaluation/Communication tests | Low | Retry-after-close, freeze window, zero-assignment publish, analytics/notification handler logic had no fast automated coverage | Added integration cases EVA-13..15 and unit tests U-10, U-11 | `tools/integration.mjs`, `tests/operations.test.ts` | `npm run verify` (192 checks), `npm test` (11) |

Earlier in the same dev line (before this audit): live Socket.IO refresh for `/workspace/venues` (`d640249`), per-card hall edit/delete (`73efe65`), workspace Venue integration (`c66b073`), Package 5 PostgreSQL migration (`9233fff`).

---

## 7. Acceptance criteria traceability (execution plan §3)

| Package | Acceptance criterion | Status | Evidence |
|---|---|---|---|
| Attendance | Last-seat concurrency cannot oversell | Met | ATT-01, advisory lock + partial unique index |
| Attendance | Duplicate scans fail | Met | ATT-08, unit U-04 |
| Attendance | Cancelled passes fail | Met | ATT-12, ATT-13 |
| Attendance | Exiting the event clears occupancy | Met | ATT-11, VEN-15 |
| Attendance | Own data is isolated | Met | ATT-04, ATT-05, ATT-06, ATT-14 |
| Attendance | Retry/recovery | Met (simulated) | ATT-13; true mid-transaction crash fault injection still recommended |
| Venue Ops | Preserve hall/booth CRUD including delete guards | Met | VEN-01..VEN-13, browser M-01..M-05 |
| Venue Ops | Event entry alone does not change hall occupancy | Met | ATT-07 / VEN-14/15, fresh-event checks |
| Venue Ops | Zone entry removes queue record | Met | VEN-14, VEN-20 |
| Venue Ops | Exit updates counters | Met | VEN-15, ATT-11 |
| Venue Ops | Invalid transitions/duplicates do not inflate counts | Met | U-04, ATT-08/10, VEN-14/15 |
| Venue Ops | UI state/refresh & validation | Met | VEN-21, M-01..M-10, live refresh `d640249` |
| Evaluation | Only assigned judges can score | Met | EVA-04 |
| Evaluation | Invalid/duplicate scores rejected | Met | EVA-03, EVA-06, U-01/U-02 |
| Evaluation | Ties rank consistently | Met | U-03, EVA-10 |
| Evaluation | Visitors cannot see provisional standings | Met | EVA-07 |
| Evaluation | Published evaluations cannot be modified | Met | EVA-12, EVA-14 |
| Evaluation | Safe publication retry | Met | EVA-13, EVA-14 |
| Communication | Cross-user inbox access denied | Met | COM-02, U-11 |
| Communication | Duplicate events do not double count | Met | DUPLICATE_TEST run + COM-06, U-10, U-11 |
| Communication | Current attendance vs total arrivals differ appropriately | Met | COM-05, COM-07, U-10 |
| Communication | Live updates and fallback refresh work | Met (manual) | M-06..M-10; socket automated test is manual/browser only (no socket.io-client dependency) |

---

## 8. Review gates checklist

- **Ownership / shared files:** changes limited to operations services, root tests/tools/docs, plus frontend Venue error copy; shared-contracts only adds two crowd subscriptions (`visitor.checked_out`, `registration.cancelled`) with no wire-envelope change. Package 5 services untouched.
- **API compatibility:** no routes removed/renamed; one new private internal route `GET /internal/holds/:registrationId` (requires valid JWT + `x-ops-internal`, hidden from Swagger); no Prisma schema/migration changes.
- **Input validation / permissions / isolation:** all new queries scoped by `organizationId` + `eventId`; role checks unchanged; internal routes require internal key.
- **Invariants & failure cases:** regressions added for races, stale leases, queue cleanup, publish retry, cancellation/checkout ordering, duplicate delivery.
- **Frontend:** `typecheck` + production build pass; bilingual strings; accessible status/aria attributes preserved.
- **Secrets/generated files:** `.orquestra/`, `.env*`, `node_modules`, `dist`, `.next`, generated Prisma clients are gitignored; no credentials committed or printed.
- **No unnecessary dependencies/architecture:** no new npm packages; no new services or migrations.

---

## 9. Known limitations & unverified items (honest status)

1. **Neon dev verification not run** — `node tools/neon-operations.mjs check` returns `STOP registration configuration - Missing registration. Run connect first.` because no Neon credentials exist in `%LOCALAPPDATA%\.orquestra-dev` here. Run `connect` (interactive, Amr/authorized developer) → `deploy` → `verify` once credentials are configured. Do not weaken guards or reset roles.
2. **Real RabbitMQ broker not tested** — local demo uses in-process event transport (including duplicate delivery). Durable queues, ack/retry/DLQ and independent-process behavior remain a coordinated integration task (`npm run infra:up` requires Docker).
3. **Real Identity / Events / Exhibitions integration pending** — operations still use the signed local demo fixture (`tools/fixtures.mjs`, `/api/v1/local-session`); Amr's `auth-service`/`organizations-service` and Omar's/Mazen's services are not in `origin/dev`. Token claims (capacity, published, projects, judgeIds) are fixture snapshots.
4. **Cross-event `scanId` uniqueness** — `Scan.id` is the global primary key (`@db.Uuid`); a `scanId` reused in another event is rejected as duplicate. Client UUIDs make accidental collision negligible; changing this needs a reviewed migration (the Neon runner pins initial migration hashes), so it was left as a documented low-risk limitation.
5. **Zero-assignment publication** — events with no scored assignment cannot be published (`EVALUATIONS_PENDING`); this is intentional per "completing assignments is required" and documented.
6. **Socket.IO room isolation/live fallback** is verified manually in browser (M-06..M-10); there is no `socket.io-client` dependency for an automated test.
7. **True mid-transaction crash injection** — reconciliation path (stale lease) is covered via the internal-entry simulation; a real crash between Registration internal call and Check-in commit still deserves fault-injection/chaos testing before a real event.

---

## 10. Troubleshooting

- **`Port … is in use`**: stop the previous demo (`Ctrl+C`) or kill listeners on 3000/4000/4005-4008/4011-4014/55432 before `npm run demo` / `npm run verify`.
- **`lock file "postmaster.pid" already exists`** after a forced kill: remove `%LOCALAPPDATA%\.orquestra-local\<hash>\postgres\postmaster.pid` only if that PID is no longer running (embedded PostgreSQL crash recovery).
- **Wrong/empty data**: demo state lives outside the repo in `%LOCALAPPDATA%\.orquestra-local`; use `npm run demo -- --fresh` for a new synthetic event.
- **Private link lost**: it is printed after `Eight services ready`; it changes on each start.
- **`Missing registration. Run connect first.`** from `neon-operations.mjs`: expected without Neon dev credentials; see §9.

---

## 11. Delivery record

- Branch: `dev` only (per team rule; `main` untouched). Commits in this execution:
  - `d640249` `feat(venues): live-refresh workspace venue screen via gateway socket events`
  - final operations fixes + tests + docs commit: see `git log -1 --stat` (`fix(operations): close audit gaps across the four operations packages`)
- Changed files in the fixes commit: `services/registration-service/src/feature.ts`, `services/checkin-service/src/feature.ts`, `services/checkin-service/src/main.ts`, `services/crowd-service/src/feature.ts`, `services/awards-service/src/feature.ts`, `services/analytics-service/src/feature.ts`, `packages/shared-contracts/src/index.ts`, `frontend/features/venues-live.tsx`, `frontend/app/operations/page.tsx`, `tests/operations.test.ts`, `tools/integration.mjs`, `docs/ops-contracts.md`, `docs/Operations-Test-Cases-and-Workflows.md`.
- Schema / migrations: none. REST contract: one new private route `GET /internal/holds/:registrationId`; crowd event subscriptions extended; no envelope change.
- Test evidence: `npm run verify` → **PASS — 192 integration checks**; `npm test` → **11/11**; `npm --prefix frontend test` → **6/6**; `npm --prefix frontend run typecheck` → pass; `npm --prefix frontend run build` → pass.
