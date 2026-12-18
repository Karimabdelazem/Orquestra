# recommendation-service · Orquestra Package 5 (Mazen)

Visitor interests, views/likes and an explainable "For you" ranking (+ trending, similar).
Port **4010**, database **recommendation_db**. Fed by `project.published` (exhibitor-service) and
`event.*` (Omar's event-service) over RabbitMQ, or over HTTP when `RABBITMQ_URL` is empty.

| Script | What it does |
|---|---|
| `npm run start:dev` | run with reload → http://localhost:4010/docs |
| `npm test` | 14 tests (no database needed) |
| `npm run seed` | the same 12 published projects as exhibitor-service + 2 interest profiles + demo views |
| `npm run token` | test JWT (default: visitor `test-visitor-1`, who has interests in the seed) |
| `npm run build` / `npm start` | production (Render) |

Scoring (`src/recommendations/recommendation-scorer.ts`): +3 category match · +1 per shared tag (max 3) ·
+0.5 published in the last 48 h · +0.2 per view today (max 2) · +0.5 per like (max 1.5) — every point comes with a reason.
