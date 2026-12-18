import { Injectable, NotFoundException } from '@nestjs/common';
import type { CatalogProject, Prisma } from '../generated/prisma/client';
import { CatalogService } from '../catalog/catalog.service';
import { InteractionsService } from '../interactions/interactions.service';
import { InterestsService } from '../interests/interests.service';
import { PrismaService } from '../prisma/prisma.service';
import { RecommendationScorer } from './recommendation-scorer';

export interface RecommendationItem {
  project: {
    id: string;
    eventId: string;
    title: string;
    summary: string | null;
    category: string;
    tags: string[];
    coverImageUrl: string | null;
    publishedAt: Date;
  };
  score: number;
  reasons: string[];
  liked?: boolean;
}

const toItem = (p: CatalogProject, score: number, reasons: string[], liked?: boolean): RecommendationItem => ({
  project: {
    id: p.projectId,
    eventId: p.eventId,
    title: p.title,
    summary: p.summary ?? null,
    category: p.category,
    tags: p.tags ?? [],
    coverImageUrl: p.coverImageUrl ?? null,
    publishedAt: p.publishedAt,
  },
  score,
  reasons,
  ...(liked === undefined ? {} : { liked }),
});
const byScoreThenNewest = (a: RecommendationItem, b: RecommendationItem) =>
  b.score - a.score || new Date(b.project.publishedAt).getTime() - new Date(a.project.publishedAt).getTime();

@Injectable()
export class RecommendationsService {
  private readonly scorer = new RecommendationScorer();

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogService: CatalogService,
    private readonly interests: InterestsService,
    private readonly interactions: InteractionsService,
  ) {}

  /** Projects shown to users: optionally one event, never projects of cancelled events. */
  private async candidates(eventId?: string): Promise<CatalogProject[]> {
    const cancelled = await this.catalogService.cancelledEventIds();
    if (eventId && cancelled.includes(eventId)) return [];
    const where: Prisma.CatalogProjectWhereInput = {};
    if (eventId) where.eventId = eventId;
    else if (cancelled.length) where.eventId = { notIn: cancelled };
    return this.prisma.catalogProject.findMany({ where });
  }

  /** "For you": personal list. Without interests yet → trending, so the page is never empty. */
  async forUser(userId: string, eventId: string | undefined, limit: number, now = new Date()) {
    const profile = await this.interests.get(userId);
    const [rows, stats, liked] = await Promise.all([this.candidates(eventId), this.interactions.stats(now), this.interactions.likedBy(userId)]);
    const hasInterests = profile.categories.length + profile.tags.length > 0;

    const items = rows.map((p) => {
      const popularity = stats.get(p.projectId) ?? { views24h: 0, likes: 0 };
      const s = hasInterests
        ? this.scorer.score(p, profile, popularity, now)
        : this.scorer.score(p, { categories: [], tags: [] }, popularity, now);
      return toItem(p, s.score, s.reasons.length ? s.reasons : ['Recently published'], liked.has(p.projectId));
    });
    const relevant = hasInterests ? items.filter((i) => i.reasons.some((r) => r.startsWith('Matches') || r.includes('shared tag'))) : items;
    return {
      mode: hasInterests ? 'personal' : 'trending',
      interests: { categories: profile.categories, tags: profile.tags },
      data: (relevant.length ? relevant : items).sort(byScoreThenNewest).slice(0, limit),
    };
  }

  async similar(projectId: string, limit: number) {
    const base = await this.prisma.catalogProject.findUnique({ where: { projectId } });
    if (!base) throw new NotFoundException({ code: 'PROJECT_NOT_IN_CATALOG', message: `Project ${projectId} is not published (yet)` });
    const rows = await this.candidates(base.eventId);
    return rows
      .filter((p) => p.projectId !== projectId)
      .map((p) => {
        const s = this.scorer.similarity(base, p);
        return toItem(p, s.score, s.reasons.map((r) => r.replace('your interest', 'this project')));
      })
      .filter((i) => i.score > 0)
      .sort(byScoreThenNewest)
      .slice(0, limit);
  }

  async trending(eventId: string | undefined, limit: number, now = new Date()) {
    const [rows, stats] = await Promise.all([this.candidates(eventId), this.interactions.stats(now)]);
    return rows
      .map((p) => {
        const s = this.scorer.score(p, { categories: [], tags: [] }, stats.get(p.projectId), now);
        return toItem(p, s.score, s.reasons.length ? s.reasons : ['Recently published']);
      })
      .sort(byScoreThenNewest)
      .slice(0, limit);
  }

  async catalogInfo() {
    return { projects: await this.prisma.catalogProject.count(), cancelledEvents: (await this.catalogService.cancelledEventIds()).length };
  }
}
