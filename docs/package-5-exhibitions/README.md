# Package 5 – Exhibitions · Mazen Waleed (244737)

| Part | Where |
|---|---|
| exhibitor-service (NestJS, :4009, PostgreSQL `exhibitor_db` via Prisma) | `services/exhibitor-service/` |
| recommendation-service (NestJS, :4010, PostgreSQL `recommendation_db` via Prisma) | `services/recommendation-service/` |
| Prisma schemas + SQL migrations | `services/*/prisma/schema.prisma`, `services/*/prisma/migrations/` |
| Frontend pages (SSG / ISR / SSR / CSR) | `frontend/app/exhibit`, `frontend/app/projects`, `frontend/features/exhibitions-live.tsx` |
| Contract for teammates | `contract.md` |
| Swagger test bodies | `swagger-test-bodies.md` |
| Individual documentation (10 sections) | `mazen-documentation.md` |

## Frontend changes (everything else is new files in Package 5 folders)
| File | Change |
|---|---|
| `frontend/features/exhibitions.tsx` | now a 6-line switch: live screen if `NEXT_PUBLIC_EXHIBITIONS_LIVE=true`, otherwise the original demo |
| `frontend/features/exhibitions-demo.tsx` | Karim's original demo screen, **unchanged** (only renamed `Exhibitions` → `ExhibitionsDemo`) |
| `frontend/components/public-nav.tsx` | one "Projects" link |
| `frontend/lib/translations.ts` | 80 Arabic strings added at the end (marked) |
| `frontend/.env.example` | Package 5 variables (marked) |

With no variables set, the frontend behaves exactly like the template (demo mode); `/projects` pages show "service not reachable".

## Run locally
PostgreSQL must be running with one database per service (`exhibitor_db`, `recommendation_db`) — each service connects only to its own
database with its own role, never to the other service's database.
```bash
# services (each folder): cp .env.example .env → fill DATABASE_URL (own DB) + JWT_SECRET (same in both)
npm install            # postinstall runs prisma generate
npm run db:migrate     # applies prisma/migrations to DATABASE_URL (DIRECT_URL is used when set, e.g. on Neon)
npm test && npm run seed && npm run start:dev
# frontend: create frontend/.env.local
NEXT_PUBLIC_EXHIBITIONS_LIVE=true
NEXT_PUBLIC_EXHIBITOR_API_URL=http://localhost:4009
NEXT_PUBLIC_RECOMMENDATION_API_URL=http://localhost:4010
DEMO_AUTH_SECRET=<same as JWT_SECRET in the services>
REVALIDATE_SECRET=<same as REVALIDATE_SECRET in exhibitor-service>
# then: cd frontend && npm install && npm run dev → /workspace/exhibitions, /projects, /exhibit, /projects/trending
```
