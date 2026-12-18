import request from 'supertest';
import { boot, eventMessage, INTERNAL_KEY, projectMessage } from './support/boot';

const EVENT = 'evt-deepminds-2026';
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa${String(n).padStart(3, '0')}`;
const fresh = new Date().toISOString();
const old = '2026-01-01T00:00:00.000Z';

describe('recommendation-service (HTTP, real AppModule)', () => {
  let t: Awaited<ReturnType<typeof boot>>;
  let http: ReturnType<typeof request>;
  const send = (msg: object, key = INTERNAL_KEY) => http.post('/recommendations/internal/catalog').set('x-internal-key', key).send(msg);

  beforeAll(async () => {
    t = await boot();
    http = request(t.app.getHttpServer());
    const projects = [
      { n: 1, title: 'Sign2Text', category: 'ai', tags: ['computer-vision', 'accessibility'], publishedAt: old },
      { n: 2, title: 'PulseGuard', category: 'health', tags: ['iot', 'wearables'], publishedAt: old },
      { n: 3, title: 'WattWise', category: 'sustainability', tags: ['ai', 'energy', 'iot'], publishedAt: fresh },
      { n: 4, title: 'VisionCart', category: 'ai', tags: ['computer-vision', 'retail'], publishedAt: old },
      { n: 5, title: 'MicroSave', category: 'fintech', tags: ['payments'], publishedAt: old },
    ];
    for (const p of projects) {
      await send(projectMessage({ projectId: id(p.n), eventId: EVENT, organizationId: 'org-msa', title: p.title, summary: `${p.title} summary`, category: p.category, tags: p.tags, coverImageUrl: null, publishedAt: p.publishedAt })).expect(202);
    }
    await send(projectMessage({ projectId: id(9), eventId: 'evt-cancel-me', title: 'Ghost', category: 'ai', tags: ['computer-vision'], publishedAt: old })).expect(202);
  });
  afterAll(() => t.app.close());

  it('internal route needs the shared key and a valid envelope', async () => {
    await send(projectMessage({ projectId: id(50) }), 'wrong-key-wrong-key').expect(401);
    await http.post('/recommendations/internal/catalog').send(projectMessage({ projectId: id(50) })).expect(401);
    await send({ messageId: 'x', type: 'something.else', version: 1, occurredAt: fresh, producer: 'x', data: {} }).expect(400);
  });

  it('the same message twice is processed once (idempotency)', async () => {
    const msg = projectMessage({ projectId: id(1), eventId: EVENT, title: 'Sign2Text v2', category: 'ai', tags: ['computer-vision', 'accessibility'], publishedAt: old }, 'same-id');
    expect((await send(msg).expect(202)).body).toMatchObject({ processed: true });
    expect((await send(msg).expect(202)).body).toEqual({ duplicate: true });
  });

  it("Omar's event.cancelled hides that event's projects everywhere", async () => {
    await send(eventMessage('event.published', 'evt-cancel-me')).expect(202);
    let trending = await http.get('/recommendations/trending?limit=50').expect(200);
    expect(trending.body.map((i: any) => i.project.id)).toContain(id(9));
    await send(eventMessage('event.cancelled', 'evt-cancel-me')).expect(202);
    trending = await http.get('/recommendations/trending?limit=50').expect(200);
    expect(trending.body.map((i: any) => i.project.id)).not.toContain(id(9));
  });

  it('without interests, "For you" falls back to trending', async () => {
    const res = await http.get(`/recommendations?eventId=${EVENT}`).set('Authorization', `Bearer ${t.token('newcomer')}`).expect(200);
    expect(res.body.mode).toBe('trending');
    expect(res.body.data[0].project.title).toBe('WattWise'); // newest gets the freshness point
  });

  it('interests are saved (normalised) and drive a personal, explained ranking', async () => {
    const me = t.token('visitor-ai');
    await http.get('/recommendations').expect(401);
    const saved = await http.put('/recommendations/interests/me').set('Authorization', `Bearer ${me}`).send({ categories: [' AI ', 'ai'], tags: ['Computer-Vision', 'iot'] }).expect(200);
    expect(saved.body).toMatchObject({ categories: ['ai'], tags: ['computer-vision', 'iot'] });
    expect((await http.get('/recommendations/interests/me').set('Authorization', `Bearer ${me}`).expect(200)).body.categories).toEqual(['ai']);

    const res = await http.get(`/recommendations?eventId=${EVENT}`).set('Authorization', `Bearer ${me}`).expect(200);
    expect(res.body.mode).toBe('personal');
    const titles = res.body.data.map((i: any) => i.project.title);
    expect(titles.slice(0, 2).sort()).toEqual(['Sign2Text v2', 'VisionCart']); // category + shared tag = 4
    expect(titles).not.toContain('MicroSave'); // nothing in common → not recommended
    expect(res.body.data[0].reasons).toEqual(expect.arrayContaining(['Matches your interest: AI']));
  });

  it('views are counted once per user per hour; likes can be undone; trending reacts', async () => {
    const pulse = id(2);
    for (const u of ['a', 'b', 'c', 'a', 'a']) {
      await http.post('/recommendations/interactions').set('Authorization', `Bearer ${t.token(`viewer-${u}`)}`).send({ projectId: pulse, type: 'view' }).expect(201);
    }
    expect(t.models.interactions.rows.filter((r) => r.projectId === pulse && r.type === 'view')).toHaveLength(3);
    const like = await http.post('/recommendations/interactions').set('Authorization', `Bearer ${t.token('viewer-a')}`).send({ projectId: pulse, type: 'like' }).expect(201);
    expect(like.body.liked).toBe(true);

    const trending = await http.get(`/recommendations/trending?eventId=${EVENT}`).expect(200);
    expect(trending.body[0].project.title).toBe('PulseGuard');
    expect(trending.body[0].reasons).toEqual(['3 views today', '1 like']);

    const mine = await http.get(`/recommendations?eventId=${EVENT}`).set('Authorization', `Bearer ${t.token('viewer-a')}`).expect(200);
    expect(mine.body.data.find((i: any) => i.project.id === pulse).liked).toBe(true);
    await http.post('/recommendations/interactions').set('Authorization', `Bearer ${t.token('viewer-a')}`).send({ projectId: pulse, type: 'unlike' }).expect(201);
    expect(t.models.interactions.rows.some((r) => r.type === 'like')).toBe(false);
    await http.post('/recommendations/interactions').set('Authorization', `Bearer ${t.token('viewer-a')}`).send({ projectId: 'nope', type: 'view' }).expect(400);
  });

  it('similar projects share the category or tags and never include the project itself', async () => {
    const res = await http.get(`/recommendations/similar/${id(4)}`).expect(200);
    const titles = res.body.map((i: any) => i.project.title);
    expect(titles[0]).toBe('Sign2Text v2');
    expect(titles).not.toContain('VisionCart');
    expect(titles).not.toContain('MicroSave');
    expect(res.body[0].reasons[0]).toBe('Matches this project: AI');
    await http.get(`/recommendations/similar/${id(77)}`).expect(404);
  });

  it('catalog info + health', async () => {
    expect((await http.get('/recommendations/catalog/info').expect(200)).body.projects).toBe(6);
    expect((await http.get('/health').expect(200)).body.status).toBe('ok');
  });
});
