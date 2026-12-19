# Realtime Evaluation and Rendering

## Hotfix 015

No schema changes, new dependencies, secrets or changes to other team members' service files. This release builds on Hotfix 014 and the existing authenticated test workspace. It does not remove its isolation or convert synthetic event IDs into real events.

### Evaluation SSE (Judging + Awards)

An authenticated Admin or Organizer opens the Judging & results section. The browser opens a same-origin `EventSource` connection:

```
GET /api/identity/ops-workspace/:organizationId/evaluation-stream
  -> Next.js session proxy -> API Gateway
  -> Organizations validates live identity and membership
  -> Gateway subscribes to the organization's event scope
```

A successful assignment, evaluation submission or result publication emits a scoped change signal. Asynchronous downstream processing of `evaluation.submitted` and `awards.published` emits another signal when the consumer succeeds. The browser requests a new authorized snapshot, which contains the persisted records. No private scores, JWTs or database credentials travel in the SSE messages.

The stream sends a `ready` event, then `evaluation-changed` events and heartbeat comments. It rechecks permission before sending each signal and heartbeat. Connection duration is bounded; the browser reconnects and synchronizes after connection loss. The gateway caps open connections and cleans up on disconnect. This uses a single existing gateway instance for local development; multiple gateway instances will need shared event distribution before a multi-instance deployment. No replay log is required because reconnect loads a new snapshot.

### Test from the website

1. Stop the running development process (Ctrl+C); from the monorepo root run `npm run dev`.
2. Sign in as Admin. Create or select an organization. Invite one Organizer and one Judge (use separate accounts and browser profiles). Use a dedicated test organization to avoid publishing the team's existing results.
3. Open **Judging & results** as Organizer. Wait for **Live · SSE** (Arabic: **مباشر · SSE**).
4. Assign a project to the Judge. In the Judge's browser, open **My scorecards**, select scores, and submit the evaluation.
5. The Organizer's assignment and provisional leaderboard update without touching Refresh. In DevTools > Network, filter for `evaluation-stream`: the HTTP response has `text/event-stream`, and the EventStream tab shows change events.
6. Publish only in the test organization. Check **Published leaderboard**. An unrelated organization must not receive the signal. A Visitor, Staff or Judge cannot open the organizer stream directly. Revoking an Organizer's role terminates authorized updates.

### NestJS interceptor

`packages/transport/src/timing.ts` defines a reusable `RequestTimingInterceptor`. It's registered by `startService` for Registration, Check-in, Venues, Crowd, Judging, Awards, Notification and Analytics. Successful handler responses include a `Server-Timing: app;dur=...` header; no sensitive values are logged. This measures application handler latency, not network, database-only, or streaming duration. For example, inspect the response headers from `http://localhost:4011/health`. Authentication and Organizations have separate bootstraps; this change does not claim to cover them or the four team services not present in the test baseline.

### Next.js rendering evidence

| Method | Route | Evidence |
|---|---|---|
| CSR | `/operations/:organizationId` | Client loads scoped snapshot, submits operations, and receives live SSE updates. |
| SSR | `/dashboard` | Dynamic server component reads HttpOnly access cookie and fetches real account and organizations without caching; HTML contains the authenticated display identity. Client still revalidates the session and loads operational metrics. No token is serialized into HTML. |
| SSG | `/workspace/[section]` | Existing `generateStaticParams` creates preview routes at build time. These are not final connected event pages. |
| ISR | Pending | Implement public published event catalog using the real Events contract; cache public metadata only, never private workspace data. |

Run `npm test` (backend compile and unit tests, no Neon changes), then `npm --prefix frontend run build` (the dashboard route must be marked dynamic). Browser and HTTP integration were tested using a separate local PostgreSQL fixture and local message bus, not the team's Neon data or a deployed RabbitMQ broker.

### Remaining course requirements

- Confirm with the instructor the PostgreSQL exception and counting of two individually owned services *excluding shared Auth*. Seven students and five realtime lab methods need an agreed differentiation plan.
- Inspect the actual dev branch for Events, Scheduling, Exhibitors and Recommendations; preserve the owners' contracts and integrate actual event IDs, publication, capacity, scheduling and published projects. Do not replace or migrate existing test-workspace data automatically.
- Complete each student's real-time feature/rendering evidence and verify each owned service's controller, injectable service, module, pipes, DTO, guard and interceptor. The existing floor-plan short polling and local-demo Socket.IO are not evidence that every student's authenticated realtime flow is complete.
- Complete ISR on real public data, authenticated real-event navigation and integration/regression tests. Verify RabbitMQ broker delivery/retries separately.
- Deploy all services, gateway and frontend online with secured configuration and URLs; Neon hosting only deploys the databases.
- Write individual documentation covering every rubric item including actual online URLs, service diagrams, API samples, database schemas, test instructions and screenshots. No placeholder URLs or unverified PASS claims.
