# Package 5 – Swagger test bodies

Tokens: in each service folder run `npm run token` (exhibitor) · `npm run token -- organizer` · `npm run token -- visitor`
→ paste into **Authorize** at `http://localhost:4009/docs` and `http://localhost:4010/docs`.

## exhibitor-service (:4009)
1. **PUT /exhibitors/me** (exhibitor)
```json
{ "displayName": "Team WattWise", "bio": "Final-year SE students at MSA.", "contactEmail": "team@wattwise.dev" }
```
2. **POST /projects** (exhibitor) → copy the returned `id`
```json
{ "eventId": "evt-deepminds-2026", "title": "My Test Project", "summary": "A short one-line summary of what it does.",
  "category": "ai", "tags": ["vision", "students"], "teamMembers": [{ "name": "Mazen Waleed", "role": "Backend" }],
  "githubRepoUrl": "https://github.com/<you>/<repo>" }
```
3. **POST /projects/{id}/submit** (exhibitor) → `status: "submitted"` (needs Omar's event-service running and the event published)
4. **POST /projects/{id}/review** (organizer) → reject needs a note (409 without it)
```json
{ "decision": "approve", "note": "Great work" }
```
5. **POST /projects/{id}/publish** (organizer) → `status: "published"` + the log shows `published project.published`
6. **GET /projects/{id}/webhook-setup** (exhibitor) → copy `secret`, then from the service folder:
`npm run webhook:test -- <id> <secret> "feat: my first live commit"` → `200 {"updated":true}` · run it again with `DELIVERY=same npm run webhook:test …` twice → second answer `{"duplicate":true}`

Error checks: POST /projects with `"eventId": "bad id!"` → 400 · submit a project of `evt-msa-tech-conf-2027` (draft) → 409 `EVENT_NOT_OPEN` · stop event-service and submit → 503 `EVENTS_UNAVAILABLE` · PATCH a submitted project → 409 `PROJECT_LOCKED`.

## recommendation-service (:4010)
1. **GET /recommendations/catalog/info** → `projects: 12` after the seed (13 after you publish one)
2. **PUT /recommendations/interests/me** (visitor)
```json
{ "categories": ["ai", "health"], "tags": ["accessibility", "computer-vision"] }
```
3. **GET /recommendations?eventId=evt-deepminds-2026** → `mode: "personal"`, each item has `score` + `reasons`
4. **POST /recommendations/interactions** (visitor) → `{ "projectId": "d0d2631c-93f5-4ea8-8c2c-0b81228cdc24", "type": "like" }` (WattWise's seeded UUID; any project id from `GET /projects` works)
5. **GET /recommendations/trending?eventId=evt-deepminds-2026** · **GET /recommendations/similar/d0d2631c-93f5-4ea8-8c2c-0b81228cdc24**
