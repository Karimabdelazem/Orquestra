# Event Planning — Omar Madani (Hotfix 017)

## Services
Omar's Event and Scheduling modules, DTOs, validation, controllers, lifecycle,
conflict checker, cascading delay and SSE design have been adapted from his
MongoDB submission to the shared Orquestra stack. No MongoDB server is required.
The supplied archive did not contain a MongoDB data export, so this is a source
and schema migration, not a migration of existing MongoDB records.

| Service | Port | Neon dev database | Role |
|---|---:|---|---|
| Event | 4003 | event_db | orq_event |
| Scheduling | 4004 | scheduling_db | orq_scheduling |

Each owns its own PostgreSQL database and Prisma schema. Scheduling obtains event
metadata over HTTP, never by joining the Event database. Event IDs are generated
UUIDs. Room labels in the agenda are Omar's existing text-based contract; actual
hall occupancy is managed separately by Venue and Check-in.

## First setup (one time, from Orquestra-Team)
Stop the old server. Use the Neon **dev** branch only. Select event_db / orq_event,
then scheduling_db / orq_scheduling; enable pooling when copying each URL.
If the roles cannot log in, an authorized owner can enable LOGIN in the dev
neondb SQL editor:
```sql
ALTER ROLE orq_event LOGIN;
ALTER ROLE orq_scheduling LOGIN;
```
If passwords are not yet set, configure them on Neon. Coordinate a password
reset with any other user of the account; never send URLs in chat or commit them.

```powershell
node tools/neon-planning.mjs connect
node tools/neon-planning.mjs deploy
npm run dev
```

The connect command validates both pooled and direct connections, including
database/role isolation, and stores each URL privately outside the repository.
To replace one incorrect URL, use `node tools/neon-planning.mjs connect event`
or `connect scheduling`. Deploy applies versioned migrations, not a reset.
`npm run dev` checks migration status and starts the 12 currently integrated
services, gateway and Next.js. Stop everything with Ctrl+C. If dependencies are
not installed, run npm ci in the root and in frontend before startup.
Local runtime still uses the same local message bus as previous hotfixes.

## API and permissions
Browser requests go through Next's same-origin proxies to the gateway.
The gateway uses the authenticated user's current identity and organization
membership; the role is not accepted from the browser. Admin and Organizer
can manage events and sessions in their authorized organization. Public
catalog/details/agenda expose only the public event lifecycle, not drafts.

- Public: GET /api/v1/events, /events/:id, /events/slug/:slug, and
  /api/v1/schedules/events/:eventId with /now and /stream.
- Authorized: /api/v1/planning/:organizationId/events (POST, GET mine),
  /events/:id (PATCH, DELETE draft), /publish, /cancel, /complete;
  /schedules/events/:eventId/sessions (POST);
  /schedules/sessions/:id (PATCH, DELETE), /delay, /cancel.
- Scheduling checks actual event dates, room overlap, speaker overlap, status
  transitions and event ownership. Related writes are serialized per event
  in PostgreSQL. Cascading delays are atomic or rejected.
- A draft's timing cannot be changed and a draft cannot be deleted while it
  has sessions. Capacity, timing and registration window are locked after
  publication to preserve registration and attendance consistency.
- Event publishes its lifecycle messages using the transactional outbox and
  the existing message bus. Notification receives event publication.
- Agenda SSE is backed by persisted schedule updates, including numeric
  event IDs for Last-Event-ID replay, a ready signal and heartbeat. The
  public UI reconnects and reloads the agenda.

## Connected UI
- /planning: SSR initial organization/event list and interactive management
  of events and agenda, reachable from Admin/Organizer Dashboard.
- /events: public catalog with 60-second ISR and interactive search/filter.
- /events/:eventId: event details and live SSE agenda.
- /events/archive: build-time static completed-event snapshot. The build
  needs a reachable gateway for actual archive data; unavailable builds
  explicitly display that status. Rebuild to update the SSG snapshot.
- /operations/:organizationId?event=:eventId: real event-scoped operations,
  including registration capacity and window, halls, check-in, notifications,
  analytics and existing realtime channels.
- English and Arabic controls, loading states, errors and responsive layouts.

The previously isolated test workspace remains available; it does not silently
become a real event. Projects are intentionally empty in the real event scope
until Mazen's Exhibitor and Recommendation services are integrated.

## Verification and remaining work
Omar's adapted unit tests and the existing suite ran against the reconstructed
Hotfix 016 baseline. Integration and browser tests use separate local PostgreSQL
databases, not your shared Neon database. The team's actual branch has not been
inspected here. Run final acceptance against the merged dev branch; do not
claim actual Neon migration, RabbitMQ production delivery, internet deployment,
or multi-gateway concurrency verified by the local tests.
