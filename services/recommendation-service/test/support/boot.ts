import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { createMemoryPrisma, MemoryPrismaModels } from './memory-prisma';

export const SECRET = 'test-secret';
export const INTERNAL_KEY = 'internal-test-key';

/** Boots the REAL AppModule with an in-memory Prisma stand-in instead of PostgreSQL. */
export async function boot() {
  Object.assign(process.env, {
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/recommendation_test',
    JWT_SECRET: SECRET,
    INTERNAL_API_KEY: INTERNAL_KEY,
    RABBITMQ_URL: '',
  });
  const { AppModule } = await import('../../src/app.module');
  const { configureApp } = await import('../../src/main');
  const { PrismaService } = await import('../../src/prisma/prisma.service');

  const mem = createMemoryPrisma();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(mem.client)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app, 'recommendation-test');
  await app.init();
  const jwt = new JwtService({ secret: SECRET });
  const token = (sub: string, roles = ['visitor']) => jwt.sign({ sub, roles });
  return { app, models: mem.models, token };
}

let n = 0;
export function projectMessage(data: Record<string, unknown>, messageId = `m-${++n}`) {
  return { messageId, type: 'project.published', version: 1, occurredAt: new Date().toISOString(), producer: 'exhibitor-service', data };
}
export function eventMessage(type: string, eventId: string, messageId = `e-${++n}`) {
  return { messageId, type, version: 1, occurredAt: new Date().toISOString(), producer: 'event-service', data: { eventId, organizationId: 'org-msa', title: eventId, startsAt: '2026-12-20T08:00:00Z', endsAt: '2026-12-21T18:00:00Z', capacity: 300 } };
}
