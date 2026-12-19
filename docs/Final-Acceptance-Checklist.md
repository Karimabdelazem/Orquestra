# Final acceptance checklist (working draft)

Run this against a dedicated test organization/event, never shared production data. Do not mark boxes based on code inspection or isolated fixture tests alone. Add the actual commit, date, tester, expected result, actual result, and screenshots or request logs when performing the final test. Hotfixes are incremental; rows remain pending until verified on the team's integrated app.

## Run and environment
- [ ] Fetch/merge latest dev safely; review changed files and confirm no credentials tracked.
- [ ] Run npm install / generate only as needed; start with npm run dev; verify all required service health endpoints, gateway and frontend.
- [ ] Run backend unit tests, frontend typecheck/build, integration tests, no unexplained failures.
- [ ] Verify each service has isolated database and least-privileged access; coordinate real DB migrations (no reset).
- [ ] Verify actual RabbitMQ delivery, idempotent retries, outbox recovery and restart.

## Identity / organizations
- [ ] Register, duplicate email rejection, login, invalid login, logout, refresh/expiration.
- [ ] Admin user CRUD, downgrade/revoke, invite creation, redemption, duplicate/expired invite rejection.
- [ ] Visitor cannot create org or access Admin pages; cross-organization/role API requests denied.
- [ ] Each role's dashboard and navigation only expose authorized real operations.

## Event planning and exhibitions (planning integrated in Hotfix 017; exhibitions pending)
- [ ] Create, edit and publish real event; dates, capacity, registration window, archive; visitor public catalog.
- [ ] Agenda/session CRUD, room/speaker overlap, out-of-event times, cascading-delay rollback and state transitions.
- [ ] Visitor public agenda SSE updates after Organizer delays a session; disconnect/reconnect with Last-Event-ID and verify no duplicate or missing update.
- [ ] Draft event hidden from visitors; only authorized organization can manage it. Published capacity, timing and registration window protected.
- [ ] Verify Neon Event/Scheduling migrations with separate service roles; no MongoDB runtime dependency.
- [ ] Verify real event catalog ISR after cache expiration and completed-event SSG from a build with gateway available.
- [ ] Exhibitor project submission, edit, review, publish; role/organization ownership.
- [ ] Recommendations from published real projects and visitor interests; no cross-event or unpublished data.
- [ ] Actual event/project IDs passed to Registration, Check-in, Venue, Crowds, Judging, Awards, Notifications and Analytics, not sample fixture IDs. Test two separate events.

## Attendance and venue
- [ ] Reserve pass, duplicate/capacity rejection, cancel, QR/pass validation; scan entry and exit.
- [ ] Prevent duplicate or invalid transitions and concurrent overcapacity; registration lease released on exit.
- [ ] Hall/booth CRUD and assignment/release; prevent deleting occupied/queued/assigned hall.
- [ ] Queue join/leave; no joining while already inside; correct visitor self-exit; occupancy never negative.
- [ ] WebSocket visitor status: Staff scans from another browser; own ticket goes Inside/Outside event without refresh; other visitor unaffected.
- [ ] Short polling floor plan updates in another browser, respects capacity and does not interfere with ongoing write.

## Evaluation and communication
- [ ] Organizer assigns real judges/projects; visitor cannot access scorecards; judge sees only assignments.
- [ ] Submit valid scores, reject invalid/duplicate evaluations, verify weighted score and tie policy.
- [ ] SSE score and provisional ranking updates without refresh; publish approved final awards only.
- [ ] Long polling inbox updates on new notice and mark-read from another session; private recipient isolation.
- [ ] Analytics counters match registration, attendance, evaluations; compare after broker settles.
- [ ] Dedicated webhook workflow (pending); verify sender/authentication, signature/replay rejection, idempotent handling and failure handling.

## Rendering and release
- [ ] Demonstrate actual CSR, SSR, SSG, ISR pages with devtools/build evidence and explanation for each owner; verify public caching never leaks private data.
- [ ] All pages work in Arabic/English, responsive mobile/desktop, accessible controls and loading/error/empty feedback.
- [ ] Cross-account data isolation, role revocation, reconnect and network failure tests; no leaked tokens or keys.
- [ ] Deploy all required services/gateway/frontend; public URLs tested; configure HTTPS, origins and safe secrets.
- [ ] Per-student documentation and diagrams include two owned services (excluding shared Auth), DTOs/guards/pipes/interceptors/modules, actual endpoints/data models/rendering/realtime/testing/online URLs.
- [ ] Instructor confirms PostgreSQL exception and seven-students/five-method allocation. Confirm final 14-service architecture and ownership.
