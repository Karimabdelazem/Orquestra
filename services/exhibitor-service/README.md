# exhibitor-service · Orquestra Package 5 (Mazen)

Exhibitor profiles, project submissions, event categories, organizer review (draft → submitted → approved → published),
and the **GitHub webhook** real-time feature. Port **4009**, database **exhibitor_db**.

| Script | What it does |
|---|---|
| `npm run start:dev` | run with reload → http://localhost:4009/docs |
| `npm test` | 44 tests (no database needed) |
| `npm run seed` | 6 categories, 12 published + 3 submitted + 1 draft project for `evt-deepminds-2026` |
| `npm run token [-- organizer \| visitor]` | test JWT for Swagger "Authorize" (default: exhibitor `test-exhibitor-1`) |
| `npm run webhook:test -- <projectId> <secret> ["msg"]` | send a signed GitHub-style push without GitHub |
| `npm run build` / `npm start` | production (Render) |

Endpoints, schemas and the webhook flow: `../../docs/package-5-exhibitions/mazen-documentation.md`.
Needs Omar's event-service (`EVENTS_SERVICE_URL`) only for `POST /projects/:id/submit`.
