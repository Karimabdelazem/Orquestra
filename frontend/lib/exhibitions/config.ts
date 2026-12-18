// Where Package 5 lives. In production every call goes through the API Gateway (/api/v1).
// The two *_URL overrides exist only to test against local services before the gateway is ready.
const GATEWAY = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(/\/+$/, '');
export const EXHIBITOR_API = (process.env.NEXT_PUBLIC_EXHIBITOR_API_URL || GATEWAY).replace(/\/+$/, '');
export const RECOMMENDATION_API = (process.env.NEXT_PUBLIC_RECOMMENDATION_API_URL || GATEWAY).replace(/\/+$/, '');

/** Live mode: the workspace Exhibitions screen uses the real services instead of the local demo state. */
export const EXHIBITIONS_LIVE = process.env.NEXT_PUBLIC_EXHIBITIONS_LIVE === 'true';

/** The event the public exhibition pages feature (Omar's event-service id). */
export const FEATURED_EVENT_ID = process.env.NEXT_PUBLIC_EXHIBITIONS_EVENT_ID || 'evt-deepminds-2026';

/** Demo workspace event ids → event-service ids (until Package 2 replaces the demo events). */
const EVENT_ID_MAP: Record<string, string> = { 'deep-minds': 'evt-deepminds-2026' };
export const toServiceEventId = (demoEventId: string) => EVENT_ID_MAP[demoEventId] ?? FEATURED_EVENT_ID;

export const categoryLabel = (slug: string) => (slug.length <= 3 ? slug.toUpperCase() : slug.charAt(0).toUpperCase() + slug.slice(1));

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
