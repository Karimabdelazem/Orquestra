import request from 'supertest';
import { boot, Booted, fakeNetwork } from './support/boot';

const EVENT = 'evt-deepminds-2026';
const body = {
  eventId: EVENT,
  title: '  WattWise – AI energy coach  ',
  summary: 'Predicts home energy waste and suggests one action a day.',
  category: 'Sustainability',
  tags: ['IoT', 'energy', 'iot'],
  teamMembers: [{ name: 'Mazen', role: 'Backend' }],
  githubRepoUrl: 'https://github.com/msa-students/wattwise',
};

describe('exhibitor-service – projects (HTTP, real AppModule)', () => {
  let t: Booted;
  let http: ReturnType<typeof request>;
  let net: ReturnType<typeof fakeNetwork>;
  const ex = () => t.token(['exhibitor'], 'student-1');
  const otherEx = () => t.token(['exhibitor'], 'student-2');
  const org = () => t.token(['organizer'], 'org-user', 'org-msa');
  const foreignOrg = () => t.token(['organizer'], 'org-user-2', 'org-other');

  beforeAll(async () => {
    t = await boot();
    http = request(t.app.getHttpServer());
  });
  beforeEach(() => {
    net = fakeNetwork({ [EVENT]: { status: 'published', organizationId: 'org-msa', title: 'Deep Minds 2026' }, 'evt-draft': { status: 'draft' }, 'evt-down': 'down' });
  });
  afterEach(() => net.spy.mockRestore());
  afterAll(() => t.app.close());

  async function createDraft(overrides: Record<string, unknown> = {}) {
    const res = await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({ ...body, ...overrides }).expect(201);
    return res.body.id as string;
  }

  it('creates a draft: trims strings, slugifies the category, de-duplicates tags, hides the secret', async () => {
    const res = await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send(body).expect(201);
    expect(res.body).toMatchObject({ title: 'WattWise – AI energy coach', category: 'sustainability', tags: ['iot', 'energy'], status: 'draft', ownerId: 'student-1' });
    expect(res.body).not.toHaveProperty('webhookSecret');
  });

  it('rejects bad input with the team error shape', async () => {
    const res = await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({ ...body, eventId: 'not valid!', hacker: 1 }).expect(400);
    expect(res.body).toMatchObject({ statusCode: 400, path: '/projects' });
    await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({ ...body, githubRepoUrl: 'https://gitlab.com/x/y' }).expect(400);
  });

  it('only exhibitors can create; anonymous users get 401', async () => {
    await http.post('/projects').send(body).expect(401);
    await http.post('/projects').set('Authorization', `Bearer ${org()}`).send(body).expect(403);
  });

  it('full lifecycle: draft → submit → approve → publish, then public + project.published sent', async () => {
    const id = await createDraft();
    await http.get(`/projects/${id}`).expect(404); // drafts are hidden from the public
    await http.get(`/projects/${id}`).set('Authorization', `Bearer ${ex()}`).expect(200); // but the owner sees it

    const sub = await http.post(`/projects/${id}/submit`).set('Authorization', `Bearer ${ex()}`).expect(200);
    expect(sub.body).toMatchObject({ status: 'submitted', organizationId: 'org-msa' });
    expect(net.calls.some((c) => c.url === `http://events.test/events/${EVENT}`)).toBe(true);

    await http.patch(`/projects/${id}`).set('Authorization', `Bearer ${ex()}`).send({ title: 'x' }).expect(409); // locked after submit

    const queue = await http.get('/projects/review-queue').set('Authorization', `Bearer ${org()}`).expect(200);
    expect(queue.body.map((p: any) => p.id)).toContain(id);
    const foreignQueue = await http.get('/projects/review-queue').set('Authorization', `Bearer ${foreignOrg()}`).expect(200);
    expect(foreignQueue.body.map((p: any) => p.id)).not.toContain(id);

    await http.post(`/projects/${id}/publish`).set('Authorization', `Bearer ${org()}`).expect(409); // must be approved first
    await http.post(`/projects/${id}/review`).set('Authorization', `Bearer ${foreignOrg()}`).send({ decision: 'approve' }).expect(403);
    await http.post(`/projects/${id}/review`).set('Authorization', `Bearer ${org()}`).send({ decision: 'approve', note: 'Great' }).expect(200);

    const pub = await http.post(`/projects/${id}/publish`).set('Authorization', `Bearer ${org()}`).expect(200);
    expect(pub.body.status).toBe('published');

    const sent = net.calls.find((c) => c.url === 'http://reco.test/recommendations/internal/catalog');
    expect(sent?.headers['x-internal-key']).toBe('internal-test-key');
    expect(sent?.body).toMatchObject({ type: 'project.published', version: 1, producer: 'exhibitor-service', data: { projectId: id, eventId: EVENT, category: 'sustainability' } });

    const list = await http.get(`/projects?eventId=${EVENT}&status=published`).expect(200);
    expect(list.body.data.map((p: any) => p.id)).toContain(id);
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20 });
    await http.get('/projects?status=draft').expect(400); // the public list never exposes drafts
    await http.get(`/projects/${id}`).expect(200);
  });

  it('rejecting needs a note; the exhibitor can fix and resubmit', async () => {
    const id = await createDraft();
    await http.post(`/projects/${id}/submit`).set('Authorization', `Bearer ${ex()}`).expect(200);
    await http.post(`/projects/${id}/review`).set('Authorization', `Bearer ${org()}`).send({ decision: 'reject' }).expect(409);
    await http.post(`/projects/${id}/review`).set('Authorization', `Bearer ${org()}`).send({ decision: 'reject', note: 'Add a demo link' }).expect(200);
    await http.patch(`/projects/${id}`).set('Authorization', `Bearer ${ex()}`).send({ demoUrl: 'https://wattwise.demo' }).expect(200);
    await http.post(`/projects/${id}/submit`).set('Authorization', `Bearer ${ex()}`).expect(200);
  });

  it("INTEGRATION with Omar's event-service: draft event 409, unknown 400, service down 503", async () => {
    const draftEvt = await createDraft({ eventId: 'evt-draft' });
    const r1 = await http.post(`/projects/${draftEvt}/submit`).set('Authorization', `Bearer ${ex()}`).expect(409);
    expect(r1.body.code).toBe('EVENT_NOT_OPEN');
    const unknown = await createDraft({ eventId: 'evt-nope' });
    expect((await http.post(`/projects/${unknown}/submit`).set('Authorization', `Bearer ${ex()}`).expect(400)).body.code).toBe('EVENT_NOT_FOUND');
    const down = await createDraft({ eventId: 'evt-down' });
    expect((await http.post(`/projects/${down}/submit`).set('Authorization', `Bearer ${ex()}`).expect(503)).body.code).toBe('EVENTS_UNAVAILABLE');
  });

  it('only the owner can edit, submit or delete; only drafts can be deleted', async () => {
    const id = await createDraft();
    await http.patch(`/projects/${id}`).set('Authorization', `Bearer ${otherEx()}`).send({ title: 'mine now' }).expect(403);
    await http.post(`/projects/${id}/submit`).set('Authorization', `Bearer ${otherEx()}`).expect(403);
    await http.delete(`/projects/${id}`).set('Authorization', `Bearer ${ex()}`).expect(204);
    await http.get(`/projects/${id}`).set('Authorization', `Bearer ${ex()}`).expect(404);
  });

  it('GET /projects/mine and invalid ids', async () => {
    await createDraft();
    const mine = await http.get('/projects/mine').set('Authorization', `Bearer ${ex()}`).expect(200);
    expect(mine.body.every((p: any) => p.ownerId === 'student-1')).toBe(true);
    expect((await http.get('/projects/not-an-id').expect(400)).body.code).toBe('INVALID_ID');
  });

  it('categories: organizer defines them, then projects must use one', async () => {
    await http.post('/categories').set('Authorization', `Bearer ${org()}`).send({ eventId: 'evt-cat-test', name: 'Health Tech' }).expect(201);
    await http.post('/categories').set('Authorization', `Bearer ${org()}`).send({ eventId: 'evt-cat-test', name: 'health tech' }).expect(409);
    const cats = await http.get('/categories?eventId=evt-cat-test').expect(200);
    expect(cats.body[0]).toMatchObject({ name: 'Health Tech', slug: 'health-tech' });
    await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({ ...body, eventId: 'evt-cat-test', category: 'Robotics' }).expect(400);
    await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({ ...body, eventId: 'evt-cat-test', category: 'Health Tech' }).expect(201);
  });

  it('exhibitor profile: PUT /exhibitors/me is an upsert', async () => {
    await http.get('/exhibitors/me').set('Authorization', `Bearer ${ex()}`).expect(404);
    const a = await http.put('/exhibitors/me').set('Authorization', `Bearer ${ex()}`).send({ displayName: 'Team WattWise' }).expect(200);
    const b = await http.put('/exhibitors/me').set('Authorization', `Bearer ${ex()}`).send({ displayName: 'Team WattWise 2' }).expect(200);
    expect(b.body.id).toBe(a.body.id);
    await http.get(`/exhibitors/${a.body.id}`).expect(200);
  });

  it('/health answers (database down in tests)', async () => {
    const res = await http.get('/health').expect(200);
    expect(res.body.status).toBe('ok');
  });
});
