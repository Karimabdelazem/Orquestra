// The scoring rule – simple on purpose, so every number can be explained in the discussion.
//   +3    the project's category is one of my interests
//   +1    for every tag I'm interested in (max +3)
//   +0.5  published in the last 48 hours
//   +0.2  per view in the last 24 h (max +2)        ← popularity
//   +0.5  per like (max +1.5)
// Every point also produces a human-readable "reason" for the UI.

export const WEIGHTS = { category: 3, tag: 1, maxTags: 3, fresh: 0.5, freshHours: 48, view: 0.2, maxViews: 2, like: 0.5, maxLikes: 1.5 } as const;

export interface ScorableProject {
  category: string;
  tags: string[];
  publishedAt: Date | string;
}
export interface Interests {
  categories: string[];
  tags: string[];
}
export interface Popularity {
  views24h: number;
  likes: number;
}
export interface Scored {
  score: number;
  reasons: string[];
}

const label = (slug: string) => (slug.length <= 3 ? slug.toUpperCase() : slug.charAt(0).toUpperCase() + slug.slice(1));
const round = (n: number) => Math.round(n * 100) / 100;

export class RecommendationScorer {
  score(project: ScorableProject, interests: Interests, popularity: Popularity = { views24h: 0, likes: 0 }, now = new Date()): Scored {
    let score = 0;
    const reasons: string[] = [];

    if (interests.categories.includes(project.category)) {
      score += WEIGHTS.category;
      reasons.push(`Matches your interest: ${label(project.category)}`);
    }
    const shared = project.tags.filter((t) => interests.tags.includes(t));
    if (shared.length) {
      score += Math.min(shared.length, WEIGHTS.maxTags) * WEIGHTS.tag;
      reasons.push(`${shared.length} shared tag${shared.length > 1 ? 's' : ''}: ${shared.join(', ')}`);
    }
    const ageHours = (now.getTime() - new Date(project.publishedAt).getTime()) / 3600_000;
    if (ageHours >= 0 && ageHours <= WEIGHTS.freshHours) {
      score += WEIGHTS.fresh;
      reasons.push('New this week');
    }
    const viewPoints = Math.min(popularity.views24h * WEIGHTS.view, WEIGHTS.maxViews);
    if (viewPoints > 0) {
      score += viewPoints;
      reasons.push(`${popularity.views24h} view${popularity.views24h > 1 ? 's' : ''} today`);
    }
    const likePoints = Math.min(popularity.likes * WEIGHTS.like, WEIGHTS.maxLikes);
    if (likePoints > 0) {
      score += likePoints;
      reasons.push(`${popularity.likes} like${popularity.likes > 1 ? 's' : ''}`);
    }
    return { score: round(score), reasons };
  }

  /** Similarity between two projects (used by "Similar projects"). */
  similarity(a: ScorableProject & { eventId?: string }, b: ScorableProject & { eventId?: string }): Scored {
    return this.score({ ...b, publishedAt: new Date(0) }, { categories: [a.category], tags: a.tags });
  }
}
