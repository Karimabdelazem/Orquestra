# Orquestra development stack

From the repository root, after configuring and migrating the existing eight
operations databases, Auth and Organizations on Neon dev, run:

```powershell
npm run dev
```

No new dependencies are needed. If upgrading from Hotfix 009, configure and migrate Organizations first; see Identity-Integration.md.
Prerequisites: Node 24.7+, existing root and frontend npm installations, the
existing private Neon settings and deployed migrations.

The command checks occupied ports, checks pooled/direct Neon access and
database isolation, builds the operations backend, Auth and Organizations, then runs the
eight operations services, gateway, Auth, Organizations and Next.js dev server together.
Open http://localhost:3000. Real account and organization pages are available through Login, Register and Workspace. The private operations URL is printed by the
operations backend. Auth Swagger is http://127.0.0.1:4001/docs.
Do not share the private operations URL.

Next.js supports development hot reload. Backend TypeScript is built once on
startup; stop and restart to load backend changes.

Ctrl+C stops the stack. The supervisor also stops its other child processes
if a process exits unexpectedly or startup fails. Port preflight refuses to
kill processes it did not start. The runner passes private Auth settings only
to Auth, the Organizations URL only to Organizations, operations settings only to the operations backend and strips
secret-like environment variables from the frontend. Never put server secrets
in frontend .env files.

Other commands remain available:

- npm run dev:local — previous root development command (local DB/broker).
- node tools/neon-operations.mjs demo — original operations-only production-built frontend demo.
- node tools/neon-auth.mjs run — standalone Auth Swagger.
- node tools/neon-operations.mjs check and node tools/neon-auth.mjs check — connectivity diagnostics.

If settings are missing, use the documented service-specific connect and deploy
commands. This runner never runs a migration, resets data or creates databases.

This is the currently integrated ten-service development stack, not all 14
planned microservices. Identity is connected to the actual account pages.
Event/operations pages still use separate demo identity. Actual RabbitMQ
and remaining service integration are separate work.
