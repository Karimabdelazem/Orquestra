# Package 5 — integrated Exhibitions

The two original Package 5 services retain their NestJS controllers, business rules, scoring, Prisma tables and webhook signature logic. The monorepo uses Prisma 6.19.2 and isolated PostgreSQL databases. Existing migrations remain unchanged. Exhibitor has an additive outbox migration. No database reset is required.

## Local startup

Use the repository root `Orquestra-Team`, not the original standalone frontend folder. Stop previous development processes. Install root dependencies with `npm ci` if needed after applying this patch. Do not run the obsolete standalone Package 5 seed/test scripts or nested package-lock installations; they were written for a separate demo environment.

In Neon select the **dev** branch. Ensure both existing service roles have login and their own unique passwords. Use the pooled connection for each matching role/database:
- `exhibitor_db` / `orq_exhibitor`
- `recommendation_db` / `orq_recommendation`

Run:
```powershell
node tools/neon-exhibitions.mjs connect
node tools/neon-exhibitions.mjs deploy
npm run dev
```
Use `node tools/neon-exhibitions.mjs connect exhibitor` (or `recommendation`) to replace an incorrect saved URL. The connection helper checks the exact Neon dev hostname, DB owner, public schema permissions and zero cross-service database access. Credentials remain outside the repository. No credentials or admin passwords belong in Git.

Expected: 14 services + gateway + Next. Use the real website at http://localhost:3000. Direct service Swagger ports 4009 and 4010 are for development only.

## Real workflow

1. Admin creates an organization and issues invitations for Organizer, Exhibitor and Judge. Register separate visitor and exhibitor accounts.
2. Organizer creates and publishes an event in Planning. Public event details link to **Projects & exhibitions**.
3. Exhibitor opens that event, creates a draft, edits/deletes drafts, optionally connects a GitHub repository, submits for review.
4. Organizer can add categories, reject with a note, approve and publish. The exhibitor can fix and resubmit rejected drafts.
5. Published projects become available under /projects (ISR), /projects/[id] (ISR) and /projects/trending (SSR); /exhibit is the static guide. The real venue booth assignment and judging scope now use published project IDs, not sample IDs.
6. Visitor opens the event's exhibition screen, selects interests, updates personal recommendations, likes/unlikes or views a project. View/like counts feed the recommendation service, not the exhibitor DB.

All signed-in writes use same-origin cookie routes and the gateway's verified organization/event role. Direct preview tokens are disabled. The older standalone preview screens remain separate and are not real data. Public APIs never return webhook secrets. The gateway allows only explicit service routes. Project publication writes the project and outbox atomically; the recommendation catalog consumes deduplicated events.

## GitHub webhook

The owner sees the secret only on the authorized setup screen. Never commit or share it. The payload URL is generated from PUBLIC_BASE_URL (default http://localhost:4000/api/v1). Real GitHub deliveries require a publicly reachable HTTPS gateway and the correct deployed URL; localhost cannot receive GitHub deliveries. Configure content type application/json and push events. The gateway forwards exact JSON bytes; the service checks HMAC, repository and delivery ID, records the latest commit with the delivery in one transaction and optionally requests Next ISR revalidation. Keep REVALIDATE_SECRET server-only and shared only between the necessary application processes. Development generates it in memory.

The local development runner uses the existing local message bus; RabbitMQ is supported through shared transport for separately started processes but delivery using a deployed broker must be verified separately.

## Final release checklist (all packages)

- [ ] npm run dev starts 14 services, gateway and frontend with every Neon connection.
- [ ] Admin CRUD, role upgrades, invitations, visitor restrictions and logout.
- [ ] Organizer creates real event, publishes, manages agenda; connected SSE clients see delay changes; reconnect replay.
- [ ] Exhibitor draft/edit/delete, reject/resubmit/approve/publish; visitor sees live catalog; judging sees the correct project.
- [ ] Registration capacity and duplicates, event check-in, hall queue, no duplicate entry, hall exit and event exit.
- [ ] Hall/booth CRUD, project assignment, capacity; safe deletion of occupied halls.
- [ ] Judge assignment, scoring, publish awards, analytics and notifications; verify event/organization isolation with two organizations.
- [ ] Recommendations, interests, likes, view tracking; verify public catalog hides canceled events.
- [ ] Verify all required individual realtime techniques and rendering modes against the course rubric and assign each teammate an explicit demonstration.
- [ ] Real public HTTPS deployment, service endpoints, broker connectivity, GitHub webhook delivery, ISR revalidation and online evidence. Do not claim these from a localhost test.
- [ ] Instructor confirmation of two qualifying microservices per person: the repository contains 14 service directories including Auth; if shared Auth is excluded, 13 remain. Confirm the final grading allocation, including the intended seventh unique realtime method.
