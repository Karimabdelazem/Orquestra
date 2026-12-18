# recommendation-service · Orquestra Package 5 (Mazen)

Visitor interests, views/likes and an explainable "For you" ranking (+ trending, similar).
Port **4010**, service-owned PostgreSQL database **recommendation_db** (Prisma). Fed by `project.published` (exhibitor-service) and
`event.*` (Omar's event-service) over RabbitMQ, or over HTTP when `RABBITMQ_URL` is empty.

| Script | What it does |
|---|---|
| `npm run db:migrate` | apply `prisma/migrations` to `DATABASE_URL` (uses `DIRECT_URL` when set, as on Neon) |
| `npm run db:migrate:dev` | create + apply a new migration while developing |
| `npm run db:generate` | regenerate Prisma Client after changing `prisma/schema.prisma` (also runs on `npm install` / `npm run build`) |
| `npm run start:dev` | run with reload → http://localhost:4010/docs |
| `npm test` | 14 tests (in-memory Prisma stand-in, no database needed) |
| `npm run seed` | the same 12 published projects as exhibitor-service (same UUIDs) + 2 interest profiles + demo views (needs a migrated database) |
| `npm run token` | test JWT (default: visitor `test-visitor-1`, who has interests in the seed) |
| `npm run build` / `npm start` | production (Render); `prebuild` regenerates Prisma Client |

Scoring (`src/recommendations/recommendation-scorer.ts`): +3 category match · +1 per shared tag (max 3) ·
+0.5 published in the last 48 h · +0.2 per view today (max 2) · +0.5 per like (max 1.5) — every point comes with a reason.

`CatalogService.handle()` writes the `processed_messages` marker and the catalog/event upsert in one Prisma transaction,
so a failed apply never marks a message as handled and duplicate `messageId`s are ignored.
