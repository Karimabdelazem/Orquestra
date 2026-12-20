# Orquestra release deployment — single Linux host

This is a prepared deployment configuration, not a claim that a public deployment already exists. It intentionally uses one persistent Linux host for the 15 independent service processes, API Gateway and production Next.js; Neon hosts 15 isolated databases and RabbitMQ runs on the server. It avoids replacing localhost-based internal contracts with a new distributed architecture. It is suitable for a course demo after verification; not sized or certified for production traffic. The proposed tools are Node 24.8+, systemd, RabbitMQ and Caddy. The actual host/domain/cost must be agreed before provisioning. Do not edit an unrelated existing server or website.

## Deployment prerequisites

- Recommended starting estimate: 4 vCPU and 8 GB RAM, with sufficient disk and swap for the first build. Measure actual memory and negotiate a smaller host only after testing. 15 NestJS runtimes, Prisma clients, Next and the broker are not the same as one static site.
- Git source including Hotfix 019 integrated on dev. Use a known tested commit.
- A dedicated Linux user `orquestra`, checkout at `/opt/orquestra` owned by that user. Node 24 installed, ensure the systemd ExecStart Node path matches `command -v node`. Install systemd, Caddy and RabbitMQ using the host's supported packages. Do not overwrite unrelated sites or firewall rules.
- An agreed public DNS name pointing to the host, HTTPS ports 80/443 permitted, only necessary SSH access, app ports 3000/4000–4015 and RabbitMQ remain loopback. Caddy automatic HTTPS requires correct DNS and reachable ports. Reference: https://caddyserver.com/docs/automatic-https and https://caddyserver.com/docs/caddyfile/directives/reverse_proxy.
- Prefer a dedicated Neon deployment branch with 15 DBs/least-privilege service owners; ensure no public user data or dev tokens are copied unnecessarily. Use direct TLS URLs; the release preflight checks each owner and that no service can connect to other service databases. Respect Neon account limits and confirm the deployment branch with the team.
- RabbitMQ: create a dedicated user and grant permissions only on the Orquestra vhost; use a strong random secret. Use a loopback AMQP URL with the correct vhost and URL-encoded credentials. No guest credentials or public management ports.
- Copy deploy/release.env.example to a protected file **outside Git**, e.g. /etc/orquestra/release.env, readable only by the deployment user (0600). Fill HTTPS origin and all database URLs and independent random 64-character hex secrets. Generate each separately. Do not commit the filled file or share it with an AI. Existing development passwords/secrets are not appropriate for public deployment. Use a unique administrator password, and rotate any previously shared password.

## Build and run

Use the repository root and the agreed Node executable. Install dependencies with dev tools included for the build.

```bash
cd /opt/orquestra
npm ci --include=dev
npm --prefix frontend ci --include=dev
node tools/release.mjs build-api
```

Check roles/database isolation and apply only reviewed migrations against the agreed deployment branch after backing it up. The migration command is separate from startup; no reset happens.

```bash
node --env-file=/etc/orquestra/release.env tools/release.mjs migrate --confirm-reviewed
node --env-file=/etc/orquestra/release.env tools/release.mjs check
```

Create the first administrator by interactive input (no plaintext password in this repository). If an admin already exists, the CLI refuses to change it unless explicit rotation is requested.

```bash
node --env-file=/etc/orquestra/release.env tools/release.mjs bootstrap-admin --confirm
```

Start the backend on one terminal or as the dedicated systemd unit. API health endpoints must be ready before building Next so SSG/ISR can read actual public data. Domain services start as separate child processes with their own DB URL, not as one monolithic Nest app. Actual RabbitMQ is used; the demo token bridge is disabled.

```bash
node --env-file=/etc/orquestra/release.env tools/release.mjs run-api
# In a different terminal once backend reports READY:
node --env-file=/etc/orquestra/release.env tools/release.mjs build-web
node --env-file=/etc/orquestra/release.env tools/release.mjs run-web
```

For persistent hosting, adapt the example systemd units in deploy/ to the actual Node binary, directory and dedicated user. Install as /etc/systemd/system/orquestra-api.service and orquestra-web.service, then daemon-reload, enable/start the backend, build Next as the unprivileged user, enable/start the frontend. Do not run development port processes concurrently. Keep secrets outside Git and journal logs. If a child exits, the supervisor stops only its own processes and systemd can restart the stack.

Copy/merge the example Caddy site block into the actual Caddy configuration; replace the example hostname with the same exact origin (hostname part) used in ORQ_PUBLIC_ORIGIN. Validate before reloading:
```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```
Caddy routes the frontend, Socket.IO and the allowlisted public project reads/GitHub webhook. Private operations go through the server-side Next cookie proxy. Internal service routes, DBs, demo sessions and revalidate endpoint are not public. Public health URLs are `https://YOUR_DOMAIN/health/{name}` for gateway, auth, organizations, event, scheduling, registration, checkin, venue, crowd, exhibitor, recommendation, judging, awards, notification, analytics, audit. Inspect service Swagger via a trusted SSH tunnel locally if needed; don't expose internal service APIs anonymously. Discuss the rubric's direct URL requirement with the instructor (each service health endpoint plus actual gateway-backed feature).

## Acceptance after deployment (not yet verified on an actual host)

- [ ] All 16 health URLs online; frontend is accessible using HTTPS.
- [ ] Admin setup/login, secure HttpOnly cookies and same-origin authorization, no demo or internal endpoints exposed.
- [ ] Test full event publication, real workspace, project/booth, registration, pass check-in, judge results, notices and analytics.
- [ ] Audit tab receives actual unique events; visitor/cross-organization read denied; check Neon audit table.
- [ ] Actual RabbitMQ publish/consume, outbox/retry and restart behavior, no duplicated audit records.
- [ ] WebSocket, long poll and SSE work between separate browsers through HTTPS; public ISR content revalidates.
- [ ] Real GitHub webhook over HTTPS, valid signature/duplicate rejection.
- [ ] Verify each individual's four rendering paths and service ownership, record actual online URLs and screenshots.
- [ ] Do not push credentials or a completed checkbox before verification.

Use a dedicated host/branch and the current approved dev SHA. Never run migrations or overwrite an existing deployment blindly. Rolling back source must be coordinated with additive migration compatibility; do not delete/reset the DB.
