// Server-side reads for the public exhibition pages (SSG / ISR / SSR).
// Never throws: when a service is unreachable during a build or a request the page still renders.
import { EXHIBITOR_API, FEATURED_EVENT_ID, RECOMMENDATION_API } from './config';
import type { ApiCategory, ApiProject, Paginated, RecommendationItem } from './types';

type CacheMode = { revalidate: number | false } | { noStore: true };

async function read<T>(url: string, fallback: T, mode: CacheMode): Promise<{ data: T; ok: boolean }> {
  try {
    const init: RequestInit & { next?: { revalidate: number | false } } =
      'noStore' in mode ? { cache: 'no-store' } : { next: { revalidate: mode.revalidate } };
    const res = await fetch(url, { ...init, headers: { accept: 'application/json' } });
    if (!res.ok) return { data: fallback, ok: false };
    return { data: (await res.json()) as T, ok: true };
  } catch {
    return { data: fallback, ok: false };
  }
}

const emptyPage: Paginated<ApiProject> = { data: [], meta: { page: 1, limit: 100, total: 0, pages: 0 } };

export const getPublishedProjects = (mode: CacheMode, eventId = FEATURED_EVENT_ID) =>
  read(`${EXHIBITOR_API}/projects?limit=100${eventId?"&eventId="+encodeURIComponent(eventId):""}`, emptyPage, mode);

export const getCategories = (mode: CacheMode, eventId = FEATURED_EVENT_ID) =>
  eventId ? read<ApiCategory[]>(`${EXHIBITOR_API}/categories?eventId=${encodeURIComponent(eventId)}`, [], mode) : Promise.resolve({data:[] as ApiCategory[],ok:true});

export async function getProject(id: string, mode: CacheMode): Promise<ApiProject | null | 'error'> {
  try {
    const init: RequestInit & { next?: { revalidate: number | false } } =
      'noStore' in mode ? { cache: 'no-store' } : { next: { revalidate: mode.revalidate } };
    const res = await fetch(`${EXHIBITOR_API}/projects/${encodeURIComponent(id)}`, init);
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) return 'error';
    return (await res.json()) as ApiProject;
  } catch {
    return 'error';
  }
}

export const getSimilar = (id: string, mode: CacheMode) =>
  read<RecommendationItem[]>(`${RECOMMENDATION_API}/recommendations/similar/${encodeURIComponent(id)}?limit=3`, [], mode);

export const getTrending = (mode: CacheMode, eventId = FEATURED_EVENT_ID) =>
  read<RecommendationItem[]>(`${RECOMMENDATION_API}/recommendations/trending?limit=12${eventId?"&eventId="+encodeURIComponent(eventId):""}`, [], mode);
