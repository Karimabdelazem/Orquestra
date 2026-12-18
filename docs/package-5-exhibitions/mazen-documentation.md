# Mazen Waleed Aboelmagd Abdelhamid (244737) · Package 5 – Exhibitions

**Project:** Orquestra · CS425 Service-Oriented Computing · MSA University
**My work:** 2 NestJS microservices (exhibitor-service, recommendation-service), the GitHub **webhook** real-time feature, and 7 Next.js pages using **SSG, ISR, SSR and CSR**.

> Before submitting: replace every `[PASTE …]` and `[Screenshot: …]`.

---

## 1. Overview

| Service | Port | Database | Purpose |
|---|---|---|---|
| **exhibitor-service** | 4009 | `exhibitor_db` | Exhibitor profiles, project submissions, event categories, the organizer review flow (draft → submitted → approved → published) and the incoming GitHub webhook. |
| **recommendation-service** | 4010 | `recommendation_db` | Visitor interests, views and likes, and an explainable "For you" ranking; plus trending and similar projects. |

Students submit projects to an event. Organizers of that event's organization approve or reject them (with a note) and publish the approved ones. Published projects appear in the public catalog, and visitors get personal recommendations with the reasons behind each one. When an exhibitor connects their GitHub repository, every push shows up on the project page immediately.

## 2. Architecture

```mermaid
flowchart LR
  B[Browser · Next.js pages] -->|HTTPS /api/v1| G[API Gateway]
  G --> EX[exhibitor-service :4009]
  G --> RE[recommendation-service :4010]
  EX --- DB1[(exhibitor_db<br/>PostgreSQL · Prisma)]
  RE --- DB2[(recommendation_db<br/>PostgreSQL · Prisma)]
  EX -->|GET /events/:id on submit| EV[Omar's event-service :4003]
  EX -->|project.published| MQ{{RabbitMQ<br/>orquestra.events}}
  EV -->|event.published / cancelled| MQ
  MQ -->|queue recommendation-service| RE
  EX -.->|fallback without RabbitMQ:<br/>POST /recommendations/internal/catalog| RE
  GH[GitHub] -->|signed push webhook| EX
  EX -.->|on-demand ISR: POST /api/revalidate| B
```

Each service owns its PostgreSQL database and connects with its own connection string (`DATABASE_URL`). Neither service reads another service's database: recommendation-service keeps its own copy of published projects, filled from `project.published` messages. Each service has its own Prisma schema (`prisma/schema.prisma`) and SQL migrations (`prisma/migrations/`); no cross-service foreign keys. IDs owned by Package 5 are PostgreSQL UUIDs; event ids stay the opaque strings from Omar's event-service.

[Screenshot: PostgreSQL / Prisma Studio showing exhibitor_db and recommendation_db tables]

## 3. API endpoints

### exhibitor-service (`/exhibitors`, `/projects`, `/categories`)
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/exhibitors/me` | exhibitor | my profile (404 until created) |
| PUT | `/exhibitors/me` | exhibitor | create or update my profile (upsert) |
| GET | `/exhibitors/:id` | public | an exhibitor's public profile |
| POST | `/projects` | exhibitor | create a draft |
| GET | `/projects` | public | published catalog — `eventId, category, tag, q, page, limit` |
| GET | `/projects/mine` | exhibitor | my projects, any status |
| GET | `/projects/review-queue` | organizer | my organization's `submitted` / `approved` projects |
| GET | `/projects/:id` | public* | published → everyone; otherwise owner / organizers only |
| PATCH | `/projects/:id` | owner | edit while `draft` or `rejected` |
| DELETE | `/projects/:id` | owner | delete a draft |
| POST | `/projects/:id/submit` | owner | send for review (checks Omar's event) |
| POST | `/projects/:id/review` | organizer | `{decision: approve | reject, note}` (note required to reject) |
| POST | `/projects/:id/publish` | organizer | approved → published, emits `project.published` |
| GET | `/projects/:id/webhook-setup` | owner | payload URL + secret for GitHub |
| POST | `/projects/:id/github-webhook` | GitHub | **real-time** signed push webhook |
| GET / POST | `/categories?eventId=` | public / organizer | the event's categories |
| GET | `/health` | public | status + database state |

Example — `POST /projects` request and response (secret never returned):
```json
{ "eventId": "evt-deepminds-2026", "title": "WattWise", "summary": "An AI energy coach…", "category": "Sustainability",
  "tags": ["AI", "energy"], "githubRepoUrl": "https://github.com/orquestra-demo/wattwise" }
```
```json
{ "id": "d0d2631c-93f5-4ea8-8c2c-0b81228cdc24", "status": "draft", "category": "sustainability", "tags": ["ai", "energy"],
  "ownerId": "test-exhibitor-1", "lastCommit": null, "pushCount": 0, "webhookConnected": false, "...": "…" }
```
Errors use the team shape: `{ "statusCode": 409, "code": "PROJECT_LOCKED", "message": "…", "path": "/projects/…", "timestamp": "…" }`.

### recommendation-service (`/recommendations`)
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/recommendations?eventId=&limit=` | logged-in | personal list: `{mode, interests, data:[{project, score, reasons, liked}]}` |
| GET / PUT | `/recommendations/interests/me` | logged-in | my categories and tags |
| POST | `/recommendations/interactions` | logged-in | `{projectId, type: view | like | unlike}` |
| GET | `/recommendations/trending?eventId=` | public | most viewed / liked in 24 h |
| GET | `/recommendations/similar/:projectId` | public | same category / shared tags |
| GET | `/recommendations/catalog/info` | public | how many projects the catalog holds |
| POST | `/recommendations/internal/catalog` | services (`x-internal-key`) | HTTP fallback for messages |

Example item: `{ "project": { "title": "Sign2Text", "category": "ai", … }, "score": 6.1, "reasons": ["Matches your interest: AI", "2 shared tags: computer-vision, accessibility", "3 views today"] }`

[Screenshot: Swagger of exhibitor-service] [Screenshot: Swagger of recommendation-service]

## 4. Database schemas

Both databases are PostgreSQL, accessed through Prisma (`prisma/schema.prisma` + `prisma/migrations/`). Column names are snake_case in SQL and mapped to camelCase in Prisma.

**exhibitor_db** (`services/exhibitor-service/prisma/schema.prisma`)
- `projects` (model `Project`): `id UUID` PK, eventId, organizationId, ownerId, title, summary (≤200), description, category (slug), tags `text[]`, teamMembers `jsonb`, githubRepoUrl, demoUrl, coverImageUrl, `status` enum (`draft|submitted|approved|rejected|published`), reviewNote, reviewedBy, submittedAt, publishedAt, webhookSecret (nullable, never mapped to the API response), lastCommit `jsonb`, lastActivityAt, pushCount, timestamps. Indexes: (status, eventId, publishedAt), eventId, ownerId.
- `categories` (model `Category`): `id UUID` PK, eventId, name, slug, description — unique (eventId, slug).
- `exhibitors` (model `Exhibitor`): `id UUID` PK, userId (unique), organizationId, displayName, bio, website, logoUrl, contactEmail.
- `webhook_deliveries` (model `WebhookDelivery`): `id UUID` PK, deliveryId (unique), projectId (FK → projects, cascade delete), event, receivedAt — rows older than 30 days are pruned opportunistically (replaces MongoDB's TTL index).

**recommendation_db** (`services/recommendation-service/prisma/schema.prisma`)
- `project_catalog` (model `CatalogProject`): projectId (PK, the UUID from exhibitor-service), eventId, organizationId, title, summary, category, tags `text[]`, coverImageUrl, publishedAt, timestamps.
- `event_refs` (model `EventRef`): eventId (PK), title, status, startsAt, endsAt.
- `interest_profiles` (model `InterestProfile`): userId (PK), categories `text[]`, tags `text[]`.
- `interactions` (model `Interaction`): `id UUID` PK, userId, projectId, `type` enum (`view|like`), bucket, createdAt — unique (userId, projectId, type, bucket).
- `processed_messages` (model `ProcessedMessage`): messageId (PK), type, processedAt. Written in the same transaction as the catalog/event upsert.

## 5. Real-time feature: Webhooks (GitHub push)

**Why webhooks:** the source of truth for "is this team still building?" is GitHub. Instead of polling GitHub's API, GitHub *pushes* an HTTP request to us the moment a commit lands. It's the natural real-time method for a server-to-server event. It's also different from every teammate's feature: Omar uses SSE, for example.

**Flow**
1. The exhibitor adds a `githubRepoUrl`. The service generates a random 48-character **per-project secret**.
2. `GET /projects/:id/webhook-setup` (owner only) returns the payload URL, the secret and 3 steps. The CSR form shows this with copy buttons.
3. The owner adds it in GitHub → Settings → Webhooks. GitHub sends `ping` → we answer `200 pong`.
4. On every `git push`, GitHub POSTs to `/projects/:id/github-webhook`. The service:
   - verifies `X-Hub-Signature-256` with HMAC-SHA256 over the **raw body** (`rawBody: true`) and `timingSafeEqual` → `401 INVALID_SIGNATURE` otherwise;
   - stores `X-GitHub-Delivery` in `webhook_deliveries` (unique index), so a redelivery returns `{duplicate: true}` (**idempotency**);
   - ignores pushes from another repository and other event types (`202`);
   - saves `lastCommit`, `lastActivityAt` and `pushCount`;
   - calls the frontend's `/api/revalidate` (**on-demand ISR**), so the static project page shows the commit immediately.

**How to test:** locally with `npm run webhook:test -- <projectId> <secret> "message"`. After deployment, push to the real repository and open GitHub → Settings → Webhooks → Recent Deliveries.

[Screenshot: GitHub Recent Deliveries with a green tick] [Screenshot: project page "Live from GitHub" with the new commit]

## 6. Next.js pages and rendering methods

My pages live in the team's shared Next.js 16 frontend (`frontend/`). They use its design tokens, `useLocale()` translations (English/Arabic, RTL) and shared UI primitives.

| Method | Page | File | Why |
|---|---|---|---|
| **SSG** | `/exhibit` | `app/exhibit/page.tsx` | Exhibitor guide + the event's categories: the same for everyone and rarely changing → generated once at build time (`dynamic = 'force-static'`). |
| **ISR** | `/projects` | `app/projects/page.tsx` | Public catalog, identical for every visitor, changes only when a project is published → static HTML, `revalidate = 60`. Search and category chips filter in the browser, so the page stays static. |
| **ISR** | `/projects/[id]` | `app/projects/[id]/page.tsx` | Pre-built with `generateStaticParams`, `revalidate = 60`, plus **on-demand revalidation**: after a GitHub push, exhibitor-service calls `app/api/revalidate/route.ts`, so the commit appears immediately. |
| **SSR** | `/projects/trending` | `app/projects/trending/page.tsx` | "Trending now" changes with every view and like → rendered on the server per request (`dynamic = 'force-dynamic'`, `cache: 'no-store'`). |
| **CSR** | `/workspace/exhibitions` | `features/exhibitions-live.tsx` | Private, role-dependent and interactive: the exhibitor's submissions + new-project form + GitHub webhook setup, the organizer's review queue (approve / reject with note / publish), and the visitor's interest picker with explained recommendations and likes. |

Live mode is switched on with `NEXT_PUBLIC_EXHIBITIONS_LIVE=true`. Without it, the original demo screen (`features/exhibitions-demo.tsx`) is shown, so the shared template keeps working for everyone.
Until the Auth Service exists, `app/api/demo-token/route.ts` signs a short-lived token for the previewed role on the server (`DEMO_AUTH_SECRET`). The token is held in memory only. `getAccessToken()` in `lib/exhibitions/client.ts` is the single place to switch to real login.

[Screenshot: /exhibit (SSG)] [Screenshot: /projects (ISR)] [Screenshot: /projects/trending (SSR)] [Screenshot: workspace Exhibitions as organizer (CSR)]

## 7. NestJS building blocks — where they are

| Block | exhibitor-service | recommendation-service |
|---|---|---|
| Controller | `projects/projects.controller.ts`, `projects/webhook/github-webhook.controller.ts`, `categories/…controller.ts`, `exhibitors/…controller.ts`, `health/…` | `recommendations/…controller.ts`, `interests/…`, `interactions/…`, `catalog/internal.controller.ts` |
| Service | `projects/projects.service.ts`, `projects/webhook/github-webhook.service.ts`, `categories/categories.service.ts`, `exhibitors/exhibitors.service.ts`, `events-client/events.client.ts`, `messaging/events.publisher.ts` | `recommendations/recommendations.service.ts`, `catalog/catalog.service.ts`, `interests/…service.ts`, `interactions/…service.ts`, `messaging/rabbit.consumer.ts` |
| Module | `app.module.ts` + `prisma`, `projects`, `categories`, `exhibitors`, `messaging`, `events-client`, `health` modules | `app.module.ts` + `prisma`, `recommendations`, `catalog`, `health` modules |
| Pipes | global `TrimStringsPipe` + `ValidationPipe` (`main.ts`); `ParseUuidPipe`, `ParseEventIdPipe` | same + `ParseUuidPipe` on `similar/:projectId` |
| Interceptor | `common/interceptors/logging.interceptor.ts` (global) | same |
| DTO | `projects/dto/project.dto.ts`, `categories/dto/…`, `exhibitors/dto/…` | `catalog/message.dto.ts`, `interests/interests.dto.ts`, `interactions/…dto.ts`, `recommendations/…dto.ts` |
| Guard | `JwtAuthGuard` (optional user on public routes) + `RolesGuard` | `JwtAuthGuard` + `InternalKeyGuard` (service-to-service) |
| Exception filter | `common/filters/http-error.filter.ts` → team error shape | same |

Business rules are pure functions in `projects/project-rules.ts` and `recommendations/recommendation-scorer.ts`, so they're unit-tested.

## 8. Integration with my teammate's service (Omar · event-service)

- **REST (synchronous):** `POST /projects/:id/submit` calls Omar's `GET /events/:id`. Only a **published** event accepts submissions, and the project takes the event's `organizationId`, so only that organization's organizers can review it. Draft → `409 EVENT_NOT_OPEN`, unknown → `400 EVENT_NOT_FOUND`, down → `503 EVENTS_UNAVAILABLE` (3 s timeout).
- **Messaging (asynchronous):** recommendation-service consumes Omar's `event.published` / `event.cancelled`. A cancelled event's projects disappear from all recommendations.
- **The other direction:** my public endpoint `GET /projects?eventId=` lets Omar's event pages list the event's published projects.

[Screenshot: submit accepted for a published event] [Screenshot: 409 EVENT_NOT_OPEN for a draft event]

## 9. Deployment

| Part | Platform | URL |
|---|---|---|
| exhibitor-service | Render (Free) | [PASTE https://….onrender.com] |
| recommendation-service | Render (Free) | [PASTE] |
| Frontend (shared) | Vercel | [PASTE] |
| Gateway | Render (Karim) | [PASTE] |

Environment variable **names** — exhibitor-service: `SERVICE_NAME, DATABASE_URL, DIRECT_URL, JWT_SECRET, CORS_ORIGIN, EVENTS_SERVICE_URL, RABBITMQ_URL, RECOMMENDATION_SERVICE_URL, INTERNAL_API_KEY, PUBLIC_BASE_URL, FRONTEND_REVALIDATE_URL, REVALIDATE_SECRET`.
recommendation-service: `SERVICE_NAME, DATABASE_URL, DIRECT_URL, JWT_SECRET, CORS_ORIGIN, RABBITMQ_URL, INTERNAL_API_KEY`.
`DATABASE_URL` is the runtime (pooled) connection to the service's OWN PostgreSQL database; `DIRECT_URL` is optional and used only by Prisma CLI migrations (direct connection, e.g. on Neon). Never use another service's database URL or the `neondb_owner` role at runtime.
Render: build `npm ci && npm run build` (regenerates Prisma Client), release/migration step `npm run db:migrate`, start `npm start`, health check `/health`.

[Screenshot: /health of both services online with "database": "up"]

## 10. Run and test locally

```bash
# terminal 1 – Omar's event-service (needed for submit)
cd services/event-service && npm install && npm run seed && npm run start:dev
# terminal 2
cd services/exhibitor-service && cp .env.example .env   # fill DATABASE_URL (exhibitor_db) + JWT_SECRET
npm install && npm run db:migrate && npm run seed && npm run start:dev   # http://localhost:4009/docs
# terminal 3
cd services/recommendation-service && cp .env.example .env   # DATABASE_URL points to recommendation_db
npm install && npm run db:migrate && npm run seed && npm run start:dev   # http://localhost:4010/docs
# tests (in-memory Prisma stand-in, no database needed)
npm test
```
Tokens: `npm run token` (exhibitor) · `npm run token -- organizer` · `npm run token -- visitor`.
Webhook without GitHub: `npm run webhook:test -- <projectId> <secret> "message"`.
Swagger test bodies: `docs/package-5-exhibitions/swagger-test-bodies.md`.

**Automated tests:** exhibitor-service 44 tests (rules, signature, full HTTP lifecycle, webhook, integration errors, seed), recommendation-service 14 tests (scorer, idempotency, cancelled events, personal ranking, interactions, similar). Both suites run without a database through a small in-memory Prisma stand-in (`test/support/memory-prisma.ts`); the Prisma schemas, migrations, seeds and services were additionally verified against a real PostgreSQL 18 database.

[Screenshot: npm test passing in both services]
