import request from 'supertest';
import { signGithubPayload } from '../src/projects/webhook/github-signature';
import { boot, Booted, fakeNetwork } from './support/boot';

const REPO = 'https://github.com/msa-students/wattwise';

function pushPayload(message = 'feat: add energy forecast', repo = REPO) {
  return JSON.stringify({
    ref: 'refs/heads/main',
    repository: { html_url: repo, full_name: 'msa-students/wattwise' },
    head_commit: { id: 'a1b2c3d4e5f6a7b8', message: `${message}\n\nlonger body`, url: `${repo}/commit/a1b2c3d`, timestamp: '2026-12-13T10:00:00+02:00', author: { name: 'Mazen Waleed' } },
  });
}

describe('REAL-TIME: GitHub webhook (HTTP, real AppModule)', () => {
  let t: Booted;
  let http: ReturnType<typeof request>;
  let net: ReturnType<typeof fakeNetwork>;
  let projectId: string;
  let secret: string;
  const ex = () => t.token(['exhibitor'], 'student-1');

  const send = (event: string, payload: string, opts: { secret?: string; delivery?: string; id?: string } = {}) =>
    http
      .post(`/projects/${opts.id ?? projectId}/github-webhook`)
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', event)
      .set('X-GitHub-Delivery', opts.delivery ?? `d-${Math.random()}`)
      .set('X-Hub-Signature-256', signGithubPayload(payload, opts.secret ?? secret))
      .send(payload);

  beforeAll(async () => {
    t = await boot({ FRONTEND_REVALIDATE_URL: 'http://frontend.test/api/revalidate', REVALIDATE_SECRET: 'rv' });
    http = request(t.app.getHttpServer());
    net = fakeNetwork({});
    const created = await http.post('/projects').set('Authorization', `Bearer ${ex()}`).send({
      eventId: 'evt-deepminds-2026', title: 'WattWise', summary: 'Energy coach', category: 'sustainability', githubRepoUrl: REPO,
    }).expect(201);
    projectId = created.body.id;
    const setup = await http.get(`/projects/${projectId}/webhook-setup`).set('Authorization', `Bearer ${ex()}`).expect(200);
    secret = setup.body.secret;
    expect(setup.body).toMatchObject({
      payloadUrl: `https://exhibitor.example.com/projects/${projectId}/github-webhook`,
      contentType: 'application/json',
      events: ['push'],
      githubSettingsUrl: `${REPO}/settings/hooks/new`,
    });
    expect(secret).toMatch(/^[a-f0-9]{48}$/);
  });
  afterAll(async () => {
    net.spy.mockRestore();
    await t.app.close();
  });

  it('only the owner can read the webhook setup', async () => {
    await http.get(`/projects/${projectId}/webhook-setup`).set('Authorization', `Bearer ${t.token(['exhibitor'], 'student-2')}`).expect(404);
  });

  it('ping → 200 pong', async () => {
    const res = await send('ping', JSON.stringify({ zen: 'Design for failure.' })).expect(200);
    expect(res.body.ok).toBe(true);
  });

  it('wrong secret or tampered body → 401 INVALID_SIGNATURE', async () => {
    expect((await send('push', pushPayload(), { secret: 'not-the-secret' }).expect(401)).body.code).toBe('INVALID_SIGNATURE');
    const payload = pushPayload();
    const res = await http.post(`/projects/${projectId}/github-webhook`).set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push').set('X-Hub-Signature-256', signGithubPayload(payload, secret)).send(payload.replace('forecast', 'FORECAST')).expect(401);
    expect(res.body.code).toBe('INVALID_SIGNATURE');
  });

  it('push → saves the latest commit, counts pushes, asks the frontend to revalidate the ISR page', async () => {
    const res = await send('push', pushPayload(), { delivery: 'delivery-1' }).expect(200);
    expect(res.body.updated).toBe(true);
    const project = await http.get(`/projects/${projectId}`).set('Authorization', `Bearer ${ex()}`).expect(200);
    expect(project.body.lastCommit).toMatchObject({ sha: 'a1b2c3d', message: 'feat: add energy forecast', author: 'Mazen Waleed', branch: 'main' });
    expect(project.body.pushCount).toBe(1);
    expect(project.body.webhookConnected).toBe(true);
    await new Promise((r) => setImmediate(r));
    const rv = net.calls.find((c) => c.url === 'http://frontend.test/api/revalidate');
    expect(rv?.body.paths).toContain(`/projects/${projectId}`);
    expect(rv?.headers['x-revalidate-secret']).toBe('rv');
  });

  it('the same delivery twice is ignored (idempotency)', async () => {
    const res = await send('push', pushPayload('second'), { delivery: 'delivery-1' }).expect(200);
    expect(res.body.duplicate).toBe(true);
    const project = await http.get(`/projects/${projectId}`).set('Authorization', `Bearer ${ex()}`).expect(200);
    expect(project.body.pushCount).toBe(1);
  });

  it('other events and pushes from another repository are accepted but ignored (202)', async () => {
    await send('issues', JSON.stringify({ action: 'opened' })).expect(202);
    const res = await send('push', pushPayload('evil', 'https://github.com/someone/else')).expect(202);
    expect(res.body.reason).toMatch(/different repository/);
  });

  it('unknown project → 404', async () => {
    await send('push', pushPayload(), { id: '00000000-0000-4000-8000-000000000000' }).expect(404);
  });
});
