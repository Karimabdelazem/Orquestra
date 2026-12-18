'use client';
// Browser-side calls for the live workspace screen (CSR).
// Token: getAccessToken() is the ONE place to swap when the Identity package (Auth Service) is ready.
// Until then it asks /api/demo-token for a short-lived token for the previewed role (server-signed,
// kept in memory only – never in localStorage, as the frontend working agreement requires).
import type { Role } from '@/lib/model';

const cache = new Map<Role, { token: string; exp: number }>();

export async function getAccessToken(role: Role): Promise<string | null> {
  const hit = cache.get(role);
  if (hit && hit.exp > Date.now() + 30_000) return hit.token;
  const res = await fetch(`/api/demo-token?role=${encodeURIComponent(role)}`, { cache: 'no-store' }).catch(() => null);
  if (!res || !res.ok) return null;
  const body = (await res.json()) as { token: string; expiresAt: number };
  cache.set(role, { token: body.token, exp: body.expiresAt });
  return body.token;
}

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

/** fetch + JSON + the team error shape { code, message }. */
export async function apiCall<T>(role: Role, url: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.auth !== false) {
    const token = await getAccessToken(role);
    if (token) headers.authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(url, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch {
    throw new ApiError(0, 'NETWORK', 'The exhibitions service is not reachable right now.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(' · ') : data.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, data.code ?? 'ERROR', message);
  }
  return data as T;
}
