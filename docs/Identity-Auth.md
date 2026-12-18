# Identity — Auth service (phase 1 reference)

**Current integration:** Hotfix 010 adds the Organizations service, gateway routing, cookie sessions and the real account UI. See [Identity-Integration.md](Identity-Integration.md) for the current run and test instructions. The original phase 1 description below is kept for reference.

This patch adds an independently runnable Auth service for development, on loopback port 4001.
It does not modify the existing gateway, operations runner, root build, frontend, or any of the eight operations services.
The service uses NestJS, Prisma and the existing dependencies in the monorepo, with its own TypeScript build (`services/auth-service/tsconfig.json`).
The .cts files deliberately keep the first standalone build outside the existing operations TypeScript build until team integration.
Node 24.7+ is required for the built-in Argon2id API; use the team's Node 24 runtime.

## Neon dev setup

The authorized database owner must enable LOGIN for the existing orq_auth role and set its password if necessary, on the dev branch only. Use the neondb database as neondb_owner for role administration. Never use that owner for the service connection.
Select dev / auth_db / orq_auth / pooling ON in Connect. Copy the original connection string privately.
From the repository root, with any previous Auth instance stopped:

```powershell
node tools/neon-auth.mjs connect
node tools/neon-auth.mjs deploy
node tools/neon-auth.mjs verify
node tools/neon-auth.mjs run
```

Proceed only after each command passes. The connect prompt is hidden; the runner validates pooled/direct URLs, exact dev host, role, owner and no other service DB access. The credentials and a separately generated Auth JWT secret are stored outside the repository in %LOCALAPPDATA%/.orquestra-dev/auth.env (Windows). The deploy command applies only the Auth migration via direct TLS; it never resets a database. Verify uses a generated synthetic account and removes only that account afterward. Run opens Swagger at http://127.0.0.1:4001/docs. Stop it with Ctrl+C. Existing operations can run on their own ports independently.

## Endpoints

| Method | Path | Input | Result |
|---|---|---|---|
| POST | /auth/register | name, email, password (12–128 characters) | 201 safe account profile; 409 duplicate email |
| POST | /auth/login | email, password | 200 accessToken, refreshToken, expiresIn, tokenType |
| POST | /auth/refresh | refreshToken | 200 rotated tokens; old refresh rejected |
| GET | /users/me | Bearer accessToken | safe account profile |
| POST | /auth/logout | Bearer accessToken | session deleted; both tokens become unusable for Auth APIs |

The access token is an account token with sub, sid, kind=account, exp, issuer=orquestra-identity and audience=orquestra-account. It deliberately contains no client-provided role, organization, event, project or capacity claims. Organization roles are not implemented here. Access token lifetime 15 minutes; session lifetime 7 days from login, not extended on refresh. Refresh tokens are random opaque values, only their SHA-256 digests are stored. Passwords are salted Argon2id hashes (Node native API, no new third-party dependency). Login uses a dummy hash for unknown accounts, and refresh uses a conditional atomic update. Auth checks active sessions on me/logout. A bounded local request limiter is only a development safeguard, not a production abuse protection strategy.

Pending: Organizations service, verified membership and real event authorization, gateway routing and token/session integration, browser session storage/cookies, login/register UI, email verification/password recovery (if agreed), TLS deployed endpoint, real authentication abuse prevention and service-to-service permission policy. The standalone Auth service is NOT a production-ready 14-service identity integration. Existing operations demo tokens are unchanged and rejected by Auth. Do not use account token as an operations token or publish this loopback service.
