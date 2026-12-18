# Contract · Package 5 – Exhibitions (Mazen Waleed, 244737)

Services: **exhibitor-service** (port 4009, `exhibitor_db`) · **recommendation-service** (port 4010, `recommendation_db`).
Behind the API Gateway every path below is prefixed with `/api/v1`.

## 1. What I CALL — Omar's event-service (Package 2)
`GET {EVENTS_SERVICE_URL}/events/:eventId` — called when an exhibitor submits a project (3-second timeout).

Fields I rely on (Omar's stable contract):
```json
{ "id": "evt-deepminds-2026", "title": "Deep Minds 2026", "status": "published",
  "startsAt": "2026-12-20T08:00:00.000Z", "endsAt": "2026-12-21T18:00:00.000Z", "organizationId": "org-msa" }
```
| Omar's answer | My response to the exhibitor |
|---|---|
| 200 + `status: "published"` | submit succeeds; project gets the event's `organizationId` |
| 200 + any other status | `409 EVENT_NOT_OPEN` |
| 404 | `400 EVENT_NOT_FOUND` |
| no answer / timeout / 5xx | `503 EVENTS_UNAVAILABLE` |

Event ids are **strings**: a 24-hex id or a readable id like `evt-deepminds-2026`.

## 2. What I CONSUME (recommendation-service)
Topic exchange `orquestra.events`, durable queue `recommendation-service`, bindings:
`project.published`, `event.published`, `event.updated`, `event.cancelled` (Omar's envelope, unchanged).
`event.cancelled` hides that event's projects from all recommendations. Duplicate `messageId`s are ignored.

## 3. What I PUBLISH (exhibitor-service)
`project.published` — when an organizer publishes an approved project.
```json
{ "messageId": "6f1c…", "type": "project.published", "version": 1, "occurredAt": "2026-12-13T10:00:00.000Z",
  "producer": "exhibitor-service",
  "data": { "projectId": "9c18e6e28debfafa465b6c01", "eventId": "evt-deepminds-2026", "organizationId": "org-msa",
            "title": "WattWise", "summary": "An AI energy coach…", "category": "sustainability",
            "tags": ["ai", "energy", "iot"], "coverImageUrl": null, "publishedAt": "2026-12-13T10:00:00.000Z" } }
```
Without `RABBITMQ_URL` the same envelope is POSTed to `recommendation-service /recommendations/internal/catalog` (header `x-internal-key`).
Notifications (Package 7) may also bind `project.published`.

## 4. Public endpoints other members can use
| Method | Path | Purpose |
|---|---|---|
| GET | `/projects?eventId=&category=&tag=&q=&page=&limit=` | published projects (Omar's event page uses `?eventId=`) |
| GET | `/projects/:id` | one published project |
| GET | `/categories?eventId=` | the event's project categories |
| GET | `/exhibitors/:id` | an exhibitor's public profile |
| GET | `/recommendations/trending?eventId=` | most viewed / liked in the last 24 h |
| GET | `/recommendations/similar/:projectId` | similar projects |

## 5. Real-time: GitHub webhook (note for Karim)
`POST /projects/:id/github-webhook` — public, called by GitHub. The body is verified with
`X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(rawBody, projectSecret)`.
**Gateway: forward this route's request body byte-for-byte (do not parse and re-serialize JSON), and keep the `X-GitHub-*` and `X-Hub-Signature-256` headers.**
