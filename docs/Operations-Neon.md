# Cloud development for Orquestra operations

This update extends hotfixes 002 and 003 to the eight implemented operations services. It adds a separate runner and leaves the existing local commands unchanged.

## Prepare the roles

In Neon on the dev branch, reset the passwords for orq_checkin, orq_venue, orq_crowd, orq_judging, orq_awards, orq_notification and orq_analytics. Then enable LOGIN on each of these existing roles in the SQL Editor. Keep the successfully connected registration account unchanged. The other six team services are outside this update.

For each service, select its database and its role, dev, and pooling ON in the Connect dialog.

## Commands

From the Orquestra-Team repository root, stop any previous demo process.

```powershell
node tools/neon-operations.mjs connect
node tools/neon-operations.mjs deploy
node tools/neon-operations.mjs verify
```

Run the next command only after the previous one passes. During connect, Registration's existing credential is checked and reused. Paste the seven other URLs at the hidden prompts, one at a time. Credentials are recorded only after both connections and database permissions pass. An interrupted connect can be resumed. To replace a single saved credential after changing its password, run `node tools/neon-operations.mjs connect checkin` (substitute its service name).

The deploy command applies the eight initial migrations using direct connections. It never resets a database or creates roles. The initial schema and migration hashes are checked to keep this deployment scoped to the tested hotfix 002 schemas. Subsequent schema changes need their own reviewed migrations.

The verify command starts the gateway and eight services locally, uses the Neon URLs for all data access, and temporarily uses in-process event delivery with duplicate delivery testing. The integration suite creates isolated synthetic event IDs in dev and leaves those synthetic records there. Registration's earlier single-service transaction test remains separate. Close all other demos before running this test.

After verify passes, run:

```powershell
node tools/neon-operations.mjs demo
```

The frontend build needs the frontend dependencies installed (`npm --prefix frontend ci`). Open the full local demo link printed by the backend on localhost:3000. Keep that link private. Press Ctrl+C in the terminal to stop the demo when finished. The runner does not start local PostgreSQL or RabbitMQ. The broker and other six services still need integration. Use synthetic data only, run one demo at a time, and do not publish this local signed-session fixture.

Credentials and cloud demo state are stored in %LOCALAPPDATA%\.orquestra-dev (Windows) or ~/.orquestra-dev (other platforms), outside the repository. Each service has its own URL; no service uses neondb_owner. Never send those files or the demo link in chat or commit them to Git. Restart after changing credentials.

## Verification during development

Connection, initial migrations, repeat deployment and all 76 integration checks passed against a local PostgreSQL 18 server with TLS and eight isolated databases. The endpoint was substituted only in the local test fixture. Actual Neon connections and performance must be verified on dev.
