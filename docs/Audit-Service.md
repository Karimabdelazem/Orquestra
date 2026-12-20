# Audit & Access History — Hotfix 019

## Scope

The new NestJS Audit service is independently executable on 4015, has its own Prisma schema, PostgreSQL database `audit_db`, and database owner `orq_audit`. It is an append-only read model of **domain activity and event/hall access**, not a full identity login or administrative security audit. It consumes the existing versioned RabbitMQ/domain outbox events: event publish/update/cancel, project publish, reservation confirm/cancel, check-in/out, zone entry/exit, evaluation and awards publication. It does not introduce a shared database, record raw request bodies, retain pass codes, passwords, JWTs, webhook secrets or scores, or allow users to modify history. References are UUIDs, visible only to authorized managers. A unique message ID and duplicate-skipping insert make delivery retries idempotent. Historical events consumed before Audit was installed are not backfilled.

The same-origin authenticated event workspace exposes an **Audit history** tab to the Admin and Organizer. The data comes from the matching actual event only. Use a new reservation or check-in and refresh the history after the outbox has delivered the event. Other roles and organizations cannot read it. Filtering, pagination, empty/error/loading states and Arabic/English are supported. No dummy records are inserted.

## Database setup — Neon dev branch

Run from the existing **neondb** SQL Editor as its administrator, on **dev** (not production). Create the role only if absent; do not replace existing roles.

```sql
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'orq_audit') THEN
    CREATE ROLE orq_audit NOLOGIN;
  END IF;
END $$;
```

If the database is absent, run this as a separate query (CREATE DATABASE cannot run in a transaction):

```sql
CREATE DATABASE audit_db OWNER orq_audit;
```

Immediately revoke inherited public access, keep the existing admin able to inspect it, and enable login.

```sql
REVOKE CONNECT ON DATABASE audit_db FROM PUBLIC;
GRANT CONNECT ON DATABASE audit_db TO orq_audit, neondb_owner;
ALTER ROLE orq_audit LOGIN;
```

Set a unique password using Neon Roles / Reset password. Connect using the audit_db / orq_audit pooled dev URL. Never share the URL in chat. If the isolation checks fail, stop and inspect the grants; never grant access to other service databases.

```powershell
npm ci
node tools/neon-audit.mjs connect
node tools/neon-audit.mjs deploy
npm run dev
```

The helper uses the existing private per-machine Neon settings outside the repo. The migration creates only the new AuditEntry table and indexes. No reset, other service migration, or database data copy is performed by the patch.

## Integration and grading

```text
Domain producer -> outbox -> RabbitMQ exchange or local test bus
  -> Audit consumer -> isolated audit_db
  -> NestJS GET /audit (scoped internal JWT)
  -> API gateway (real-account + event membership check)
  -> Next.js same-origin cookie proxy -> Audit history tab
```

Read API through the cookie proxy:
`GET /api/identity/ops-workspace/{organizationId}/events/{eventId}/audit?category=access&page=1`.
Category: all/access/activity; page: 1–1000, 30 entries/page. Response: `{items:[{id,kind,source,subjectId,zoneId,occurredAt}],page,hasMore}`.
No writes/deletes exposed. Direct backend allows only authorized short-lived scoped operations tokens; no frontend token issuance.

Building blocks: Controller (Api), injectable service (History), validated HistoryQueryDto, Db provider in services/audit-service/src/feature.ts and db.ts, bootstrap main.ts. The shared Nest module, global ValidationPipe, Guard, RequestTimingInterceptor and error filter are applied by packages/transport/src/app.ts. The service has Swagger locally at http://127.0.0.1:4015/docs.

The 15 service directories now include 14 non-shared domain services plus Auth. Confirm ownership and the instructor's per-student realtime/rendering interpretation; adding Audit alone does not establish a full grade.
