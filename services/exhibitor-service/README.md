# exhibitor-service · Orquestra Package 5 (Mazen)

Exhibitor profiles, project submissions, event categories, organizer review (draft → submitted → approved → published),
and the **GitHub webhook** real-time feature. Port **4009**, service-owned PostgreSQL database **exhibitor_db** (Prisma).

| Script | What it does |
|---|---|
| `npm run db:migrate` | apply `prisma/migrations` to `DATABASE_URL` (uses `DIRECT_URL` when set, as on Neon) |
| `npm run db:migrate:dev` | create + apply a new migration while developing |
| `npm run db:generate` | regenerate Prisma Client after changing `prisma/schema.prisma` (also runs on `npm install` / `npm run build`) |
| `npm run start:dev` | run with reload → http://localhost:4009/docs |
| `npm test` | 44 tests (in-memory Prisma stand-in, no database needed) |
| `npm run seed` | 6 categories, 12 published + 3 submitted + 1 draft project for `evt-deepminds-2026` (needs a migrated database) |
| `npm run token [-- organizer \| visitor]` | test JWT for Swagger "Authorize" (default: exhibitor `test-exhibitor-1`) |
| `npm run webhook:test -- <projectId> <secret> ["msg"]` | send a signed GitHub-style push without GitHub |
| `npm run build` / `npm start` | production (Render); `prebuild` regenerates Prisma Client |

Setup: copy `.env.example` → `.env`, set `DATABASE_URL` (this service's own database, e.g. `postgresql://orq_exhibitor:…@localhost:5432/exhibitor_db`) and `JWT_SECRET`, then `npm install && npm run db:migrate && npm run seed && npm run start:dev`.

Endpoints, schemas, migrations and the webhook flow: `../../docs/package-5-exhibitions/mazen-documentation.md`.
Needs Omar's event-service (`EVENTS_SERVICE_URL`) only for `POST /projects/:id/submit`.
