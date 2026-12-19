export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

/** fetch + JSON + the team error shape { code, message }. */
export async function apiCall<T>(scope: string, url: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  // The gateway derives identity and role from the signed-in account.
  let res: Response;
  try {
    res = await fetch("/api/identity/exhibitions/"+scope+"/"+url.replace(/^.*?\/api\/v1\//,""), { method: init.method ?? 'GET', headers, body: ["POST","PUT","PATCH"].includes(init.method??"GET") ? JSON.stringify(init.body??{}) : undefined,cache:"no-store",keepalive:true });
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
