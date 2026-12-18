import type { Project } from '../generated/prisma/client';
import type { LastCommit } from './project-status';

export interface ProjectResponse {
  id: string;
  eventId: string;
  organizationId: string | null;
  ownerId: string;
  title: string;
  summary: string;
  description: string | null;
  category: string;
  tags: string[];
  teamMembers: { name: string; role?: string }[];
  githubRepoUrl: string | null;
  demoUrl: string | null;
  coverImageUrl: string | null;
  status: string;
  reviewNote: string | null;
  submittedAt: Date | null;
  publishedAt: Date | null;
  lastCommit: LastCommit | null;
  lastActivityAt: Date | null;
  pushCount: number;
  webhookConnected: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** teamMembers is stored as JSONB: keep only entries that still look like { name, role? }. */
function toTeamMembers(value: unknown): { name: string; role?: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((m) => ({
    name: String(m.name ?? ''),
    ...(m.role ? { role: String(m.role) } : {}),
  }));
}

/** lastCommit is stored as JSONB with an ISO timestamp; an entry without "at" is treated as empty. */
function toLastCommit(value: unknown): LastCommit | null {
  if (!isRecord(value) || !value.at) return null;
  const pick = (key: string) => (value[key] === undefined || value[key] === null ? undefined : String(value[key]));
  return {
    ...(pick('sha') !== undefined ? { sha: pick('sha') } : {}),
    ...(pick('message') !== undefined ? { message: pick('message') } : {}),
    ...(pick('author') !== undefined ? { author: pick('author') } : {}),
    ...(pick('url') !== undefined ? { url: pick('url') } : {}),
    at: String(value.at),
    ...(pick('branch') !== undefined ? { branch: pick('branch') } : {}),
  };
}

/** The API shape. The webhook secret is NEVER included here. */
export function toProjectResponse(p: Project): ProjectResponse {
  return {
    id: p.id,
    eventId: p.eventId,
    organizationId: p.organizationId ?? null,
    ownerId: p.ownerId,
    title: p.title,
    summary: p.summary,
    description: p.description ?? null,
    category: p.category,
    tags: p.tags ?? [],
    teamMembers: toTeamMembers(p.teamMembers),
    githubRepoUrl: p.githubRepoUrl ?? null,
    demoUrl: p.demoUrl ?? null,
    coverImageUrl: p.coverImageUrl ?? null,
    status: p.status,
    reviewNote: p.reviewNote ?? null,
    submittedAt: p.submittedAt ?? null,
    publishedAt: p.publishedAt ?? null,
    lastCommit: toLastCommit(p.lastCommit),
    lastActivityAt: p.lastActivityAt ?? null,
    pushCount: p.pushCount ?? 0,
    webhookConnected: (p.pushCount ?? 0) > 0,
    createdAt: p.createdAt ?? null,
    updatedAt: p.updatedAt ?? null,
  };
}
