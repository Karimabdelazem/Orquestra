# Realtime operations — Hotfix 016

This release builds on Hotfix 015. It uses the real accounts and persisted records of the existing **isolated test workspace**. It adds no dependencies, schema migrations or keys. It does not pretend that the sample event/projects are the team's real Events/Exhibitors data.

## Communication package: HTTP long polling

A visitor or another authenticated member opens Inbox. The same-origin Next.js session proxy calls `GET /api/v1/ops-workspace/:orgId/notifications/wait?cursor=...`. The gateway checks real identity, calls Notification's `GET /notifications/wait`, and verifies identity again before returning.

Notification calculates a SHA-256 revision from the signed-in account's own visible first page of persisted notices (including read status). The first request gets a revision immediately; subsequent requests remain open for up to 12 seconds, completing earlier only when the account's visible revision changes. The service wakes waiting requests after the notice transaction or read action commits. Revisions are not UUIDs, secrets, authorization grants, or data cursors for pagination. The response only contains `{"cursor":"<64 hex characters>"}`. The browser fetches an authorized snapshot on change, reissues the request, backs off on errors, aborts on navigation, and pauses new polling while hidden. Connection limits and bounded timeouts avoid unbounded request accumulation. Other accounts' private notices do not advance this account's revision; timeout recovery works even if a wake signal is missed.

Evidence: `services/notification-service/src/notice-wait.ts`, `feature.ts`, `frontend/app/operations/notification-poll.ts`. In Network, filter `notifications/wait` to see a pending HTTP GET complete when an actual notice changes (not a short polling interval). No user data is returned by the wait endpoint.

## Attendance package: visitor WebSocket

The Visitor opens My pass. The same-origin authenticated POST `attendance-ticket` creates a single-use opaque 20-second connection ticket. The browser uses the existing Socket.IO client, WebSocket transport only, to connect to the gateway's `/attendance` namespace. This is separate from the existing local demo socket. The server checks the allowed origin, consumes the ticket exactly once, and checks live identity and Visitor role. The subscription key includes organization, event and visitor. The service bus emits a scoped invalidation after consumption of real registration and attendance events; the gateway sends only `attendance-changed` with no payload to that visitor. The client re-fetches its own authoritative snapshot. The pass shows Inside or Outside event from Check-in's status (not a possibly stale Registration lease). Cancellation remains disabled while the registration lease or visit is active. Live access is checked on changes and periodic heartbeats; connections expire after 45 seconds and reconnect using a fresh ticket. Tickets and sockets are bounded in memory; client and server remove listeners on disconnect.

Evidence: `api-gateway/src/attendance-socket.ts`, `packages/transport/src/app.ts`, `frontend/app/operations/attendance-live.ts`. In Network > WS, the socket runs on the existing local gateway, with a 101 WebSocket upgrade, followed by attendance namespace frames. Unlike SSE, this uses bidirectional WebSocket transport, though the product only needs server-to-client change signals and handshake/authentication.

## Manual acceptance (save for final full-system test)

- In a fresh test organization, make two visitor accounts and a Staff account. Visitor A opens My pass and reserves a pass. Wait for Live · WebSocket. Staff scans A into the event and out. A changes Outside event → Inside → Outside event without refresh. B must not receive A's signals. Never scan a real attendee for a demo test.
- From a second browser/profile of A, trigger a new reservation or cancellation while A's Inbox is open with Live · Long polling. The correct notice appears without a refresh. Mark it read in one session and confirm it updates in the other. B sees no private notice.
- Verify a normal member cannot access another organization's workspace, a Staff account cannot request a visitor connection ticket, and logout/revocation ends updates.
- Disconnect and reconnect network locally; the status should move from offline/connecting to live and fetch current data without duplicate writes.
- Repeat in Arabic, using the exact status text shown. Check keyboard access and narrow/mobile view.

## Deployment boundary

Local development uses the already-existing loopback gateway and frontend origin. The single-process in-memory subscriptions need a same-origin/TLS-friendly configured gateway URL and shared event delivery if scaling to multiple instances. The demo Socket.IO path is not production evidence. No online or real Neon/RabbitMQ deployment has been verified.

The current academic evidence covers four lab methods in authenticated test flows: Venue floor plan short polling; Evaluation SSE; Communication long polling; Attendance WebSockets. The dedicated webhook workflow and actual team-owned service integration/ISR/online deployment remain. The full rubric applies to each student's own work; seven students cannot all have distinct methods from only five methods without instructor clarification.
