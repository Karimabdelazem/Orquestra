import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose from 'mongoose';
import { MemoryModel } from './memory-model';

export const SECRET = 'test-secret';

export interface Booted {
  app: INestApplication;
  models: { project: MemoryModel; delivery: MemoryModel; category: MemoryModel; exhibitor: MemoryModel };
  token: (roles: string[], sub?: string, organizationId?: string) => string;
}

/** Boots the REAL AppModule (all modules, guards, pipes, interceptor, filter) with in-memory models. */
export async function boot(env: Record<string, string> = {}): Promise<Booted> {
  Object.assign(process.env, {
    MONGODB_URI: 'mongodb://127.0.0.1:1',
    MONGODB_DB_NAME: 'exhibitor_test',
    JWT_SECRET: SECRET,
    EVENTS_SERVICE_URL: 'http://events.test',
    RECOMMENDATION_SERVICE_URL: 'http://reco.test',
    INTERNAL_API_KEY: 'internal-test-key',
    PUBLIC_BASE_URL: 'https://exhibitor.example.com',
    RABBITMQ_URL: '',
    ...env,
  });
  const { AppModule } = await import('../../src/app.module');
  const { configureApp } = await import('../../src/main');
  const { Project, WebhookDelivery } = await import('../../src/projects/schemas');
  const { Category } = await import('../../src/categories/category.schema');
  const { Exhibitor } = await import('../../src/exhibitors/exhibitor.schema');

  const models = {
    project: new MemoryModel(),
    delivery: new MemoryModel([['deliveryId']], false),
    category: new MemoryModel([['eventId', 'slug']]),
    exhibitor: new MemoryModel([['userId']]),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getConnectionToken()).useValue(mongoose.createConnection())
    .overrideProvider(getModelToken(Project.name)).useValue(models.project)
    .overrideProvider(getModelToken(WebhookDelivery.name)).useValue(models.delivery)
    .overrideProvider(getModelToken(Category.name)).useValue(models.category)
    .overrideProvider(getModelToken(Exhibitor.name)).useValue(models.exhibitor)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false, rawBody: true });
  configureApp(app, 'exhibitor-test');
  await app.init();
  const jwt = new JwtService({ secret: SECRET });
  const token = (roles: string[], sub = `u-${roles[0]}`, organizationId?: string) =>
    jwt.sign({ sub, roles, ...(organizationId ? { organizationId } : {}) });
  return { app, models, token };
}

/** Routes fetch() calls of the service to fake Omar's event-service and the recommendation fallback. */
export function fakeNetwork(events: Record<string, { status: string; organizationId?: string; title?: string } | 'down'>) {
  const calls: { url: string; body?: any; headers?: any }[] = [];
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input: any, init?: any) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : undefined, headers: init?.headers });
    const m = url.match(/^http:\/\/events\.test\/events\/(.+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      const ev = events[id];
      if (ev === 'down') throw new TypeError('fetch failed');
      if (!ev) return new Response(JSON.stringify({ code: 'EVENT_NOT_FOUND' }), { status: 404 });
      return new Response(
        JSON.stringify({ id, title: ev.title ?? id, status: ev.status, organizationId: ev.organizationId ?? 'org-msa', startsAt: '2026-12-20T08:00:00Z', endsAt: '2026-12-21T18:00:00Z' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.startsWith('http://reco.test/')) return new Response('{}', { status: 201 });
    return new Response('{}', { status: 200 });
  });
  return { calls, spy };
}
