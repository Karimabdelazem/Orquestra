import { Project } from './schemas';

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
  lastCommit: Project['lastCommit'] | null;
  lastActivityAt: Date | null;
  pushCount: number;
  webhookConnected: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

type Stored = Project & { _id: unknown };

/** The API shape. The webhook secret is NEVER included here. */
export function toProjectResponse(p: Stored): ProjectResponse {
  return {
    id: String(p._id),
    eventId: p.eventId,
    organizationId: p.organizationId ?? null,
    ownerId: p.ownerId,
    title: p.title,
    summary: p.summary,
    description: p.description ?? null,
    category: p.category,
    tags: p.tags ?? [],
    teamMembers: (p.teamMembers ?? []).map((m) => ({ name: m.name, ...(m.role ? { role: m.role } : {}) })),
    githubRepoUrl: p.githubRepoUrl ?? null,
    demoUrl: p.demoUrl ?? null,
    coverImageUrl: p.coverImageUrl ?? null,
    status: p.status,
    reviewNote: p.reviewNote ?? null,
    submittedAt: p.submittedAt ?? null,
    publishedAt: p.publishedAt ?? null,
    lastCommit: p.lastCommit?.at ? p.lastCommit : null,
    lastActivityAt: p.lastActivityAt ?? null,
    pushCount: p.pushCount ?? 0,
    webhookConnected: (p.pushCount ?? 0) > 0,
    createdAt: p.createdAt ?? null,
    updatedAt: p.updatedAt ?? null,
  };
}
