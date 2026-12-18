// Package 5 – Exhibitions (Mazen Waleed): API shapes of exhibitor-service and recommendation-service.
// Contract: docs/contracts/package-5-exhibitions.md

export type ProjectStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'published';

export interface ApiProject {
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
  status: ProjectStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  lastCommit: { sha?: string; message?: string; author?: string; url?: string; at?: string; branch?: string } | null;
  pushCount: number;
  webhookConnected: boolean;
}

export interface ApiCategory {
  id: string;
  eventId: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; pages: number };
}

export interface RecommendationItem {
  project: { id: string; eventId: string; title: string; summary: string | null; category: string; tags: string[]; coverImageUrl: string | null; publishedAt: string };
  score: number;
  reasons: string[];
  liked?: boolean;
}

export interface ForYouResponse {
  mode: 'personal' | 'trending';
  interests: { categories: string[]; tags: string[] };
  data: RecommendationItem[];
}

export interface WebhookSetup {
  payloadUrl: string;
  contentType: string;
  secret: string;
  events: string[];
  githubSettingsUrl: string;
  steps: string[];
}
