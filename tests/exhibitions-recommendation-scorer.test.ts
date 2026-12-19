import { RecommendationScorer } from '../services/recommendation-service/src/recommendations/recommendation-scorer';

describe('RecommendationScorer', () => {
  const s = new RecommendationScorer();
  const now = new Date('2026-12-13T12:00:00Z');
  const old = new Date('2026-11-01T00:00:00Z');

  it('category +3, each shared tag +1, with readable reasons', () => {
    const r = s.score({ category: 'ai', tags: ['iot', 'energy', 'x'], publishedAt: old }, { categories: ['ai'], tags: ['iot', 'energy'] }, undefined, now);
    expect(r.score).toBe(5);
    expect(r.reasons).toEqual(['Matches your interest: AI', '2 shared tags: iot, energy']);
  });

  it('caps tags at +3, views at +2 and likes at +1.5', () => {
    const r = s.score(
      { category: 'health', tags: ['a', 'b', 'c', 'd', 'e'], publishedAt: old },
      { categories: [], tags: ['a', 'b', 'c', 'd', 'e'] },
      { views24h: 50, likes: 10 },
      now,
    );
    expect(r.score).toBe(3 + 2 + 1.5);
  });

  it('gives +0.5 for projects published in the last 48 h only', () => {
    expect(s.score({ category: 'x', tags: [], publishedAt: new Date('2026-12-12T12:00:00Z') }, { categories: [], tags: [] }, undefined, now).score).toBe(0.5);
    expect(s.score({ category: 'x', tags: [], publishedAt: new Date('2026-12-10T12:00:00Z') }, { categories: [], tags: [] }, undefined, now).score).toBe(0);
  });

  it('no match → score 0 and no reasons', () => {
    expect(s.score({ category: 'fintech', tags: ['pay'], publishedAt: old }, { categories: ['ai'], tags: ['iot'] }, undefined, now)).toEqual({ score: 0, reasons: [] });
  });

  it('similarity uses category and tags, never freshness', () => {
    const a = { category: 'ai', tags: ['vision'], publishedAt: now };
    expect(s.similarity(a, { category: 'ai', tags: ['vision', 'x'], publishedAt: now }).score).toBe(4);
    expect(s.similarity(a, { category: 'iot', tags: [], publishedAt: now }).score).toBe(0);
  });
});
