// TEMPORARY bridge until the Identity package (Auth Service) is live – Package 5 (Mazen).
// The workspace only has a "Preview as <role>" switcher, but the real services require a JWT.
// This route signs a short-lived HS256 token for the previewed role with the services' shared
// secret. It is OFF unless DEMO_AUTH_SECRET is set (server-only variable, never NEXT_PUBLIC).
// Replace getAccessToken() in lib/exhibitions/client.ts with the real login flow and delete this file.
import { createHmac } from 'crypto';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const USERS: Record<string, { sub: string; roles: string[] }> = {
  Organizer: { sub: 'test-organizer-1', roles: ['organizer'] },
  Admin: { sub: 'test-admin-1', roles: ['admin'] },
  Exhibitor: { sub: 'test-exhibitor-1', roles: ['exhibitor'] },
  Visitor: { sub: 'test-visitor-1', roles: ['visitor'] },
  Judge: { sub: 'test-judge-1', roles: ['judge'] },
  Staff: { sub: 'test-staff-1', roles: ['visitor'] },
};

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

export function GET(req: Request) {
  const secret = process.env.DEMO_AUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ code: 'DEMO_AUTH_DISABLED', message: 'Demo tokens are disabled (DEMO_AUTH_SECRET is not set).' }, { status: 404 });
  }
  const role = new URL(req.url).searchParams.get('role') ?? '';
  const user = USERS[role];
  if (!user) return NextResponse.json({ code: 'UNKNOWN_ROLE', message: `Unknown role "${role}"` }, { status: 400 });

  const now = Math.floor(Date.now() / 1000);
  const ttl = 60 * 60;
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ ...user, email: `${user.sub}@orquestra.test`, organizationId: process.env.DEMO_ORGANIZATION_ID ?? 'org-msa', iat: now, exp: now + ttl }));
  const signature = b64url(createHmac('sha256', secret).update(`${header}.${payload}`).digest());
  return NextResponse.json(
    { token: `${header}.${payload}.${signature}`, expiresAt: (now + ttl) * 1000, sub: user.sub },
    { headers: { 'cache-control': 'no-store' } },
  );
}
