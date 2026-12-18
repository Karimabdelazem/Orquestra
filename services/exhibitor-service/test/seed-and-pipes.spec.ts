import { BadRequestException } from '@nestjs/common';
import { ParseEventIdPipe } from '../src/common/pipes/parse-event-id.pipe';
import { TrimStringsPipe } from '../src/common/pipes/trim-strings.pipe';
import { slugify } from '../src/common/slug';
import { CATEGORIES, PROJECTS } from '../scripts/seed';

describe('seed data follows the service rules', () => {
  const slugs = CATEGORIES.map((c) => slugify(c.name));
  it.each(PROJECTS.map((p) => [p.title, p] as const))('%s', (_t, p) => {
    expect(slugs).toContain(p.category);
    expect(p.summary.length).toBeLessThanOrEqual(200);
    expect(p.tags.length).toBeLessThanOrEqual(10);
  });
  it('has 12 published, 3 submitted and 1 draft', () => {
    const count = (s?: string) => PROJECTS.filter((p) => (p.status ?? 'published') === s).length;
    expect([count('published'), count('submitted'), count('draft')]).toEqual([12, 3, 1]);
  });
});

describe('custom pipes', () => {
  it('ParseEventIdPipe accepts ObjectIds and readable ids only', () => {
    const pipe = new ParseEventIdPipe();
    expect(pipe.transform('evt-deepminds-2026')).toBe('evt-deepminds-2026');
    expect(pipe.transform('665f1c2ab1e4c3a1d2f00001')).toBe('665f1c2ab1e4c3a1d2f00001');
    expect(() => pipe.transform('../etc/passwd')).toThrow(BadRequestException);
    expect(new ParseEventIdPipe(true).transform(undefined)).toBeUndefined();
  });
  it('TrimStringsPipe trims nested body strings and leaves params alone', () => {
    const pipe = new TrimStringsPipe();
    expect(pipe.transform({ a: ' x ', b: [' y '], c: { d: ' z ' }, n: 1 }, { type: 'body' })).toEqual({ a: 'x', b: ['y'], c: { d: 'z' }, n: 1 });
    expect(pipe.transform(' p ', { type: 'param' })).toBe(' p ');
  });
});
