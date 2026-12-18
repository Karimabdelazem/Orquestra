import { CATALOG, PROFILES } from '../scripts/seed';

it('seed mirrors 12 published projects with valid ids and lower-case categories/tags', () => {
  expect(CATALOG).toHaveLength(12);
  for (const p of CATALOG) {
    expect(p.projectId).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-8[a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(p.category).toBe(p.category.toLowerCase());
    expect(p.tags.every((t) => t === t.toLowerCase())).toBe(true);
  }
  expect(new Set(CATALOG.map((p) => p.projectId)).size).toBe(12);
  expect(PROFILES.map((p) => p.userId)).toContain('test-visitor-1');
});
