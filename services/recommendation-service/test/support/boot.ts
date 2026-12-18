import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose from 'mongoose';
import { MemoryModel } from './memory-model';

export const SECRET = 'test-secret';
export const INTERNAL_KEY = 'internal-test-key';

/** Boots the REAL AppModule with in-memory models instead of MongoDB. */
export async function boot() {
  Object.assign(process.env, { MONGODB_URI: 'mongodb://127.0.0.1:1', JWT_SECRET: SECRET, INTERNAL_API_KEY: INTERNAL_KEY, RABBITMQ_URL: '' });
  const { AppModule } = await import('../../src/app.module');
  const { configureApp } = await import('../../src/main');
  const { CatalogProject, EventRef, ProcessedMessage } = await import('../../src/catalog/schemas');
  const { InterestProfile } = await import('../../src/interests/interest-profile.schema');
  const { Interaction } = await import('../../src/interactions/interaction.schema');
  const models = {
    catalog: new MemoryModel([['projectId']]),
    events: new MemoryModel([['eventId']]),
    processed: new MemoryModel([['messageId']], false),
    interests: new MemoryModel([['userId']]),
    interactions: new MemoryModel([['userId', 'projectId', 'type', 'bucket']]),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getConnectionToken()).useValue(mongoose.createConnection())
    .overrideProvider(getModelToken(CatalogProject.name)).useValue(models.catalog)
    .overrideProvider(getModelToken(EventRef.name)).useValue(models.events)
    .overrideProvider(getModelToken(ProcessedMessage.name)).useValue(models.processed)
    .overrideProvider(getModelToken(InterestProfile.name)).useValue(models.interests)
    .overrideProvider(getModelToken(Interaction.name)).useValue(models.interactions)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app, 'recommendation-test');
  await app.init();
  const jwt = new JwtService({ secret: SECRET });
  const token = (sub: string, roles = ['visitor']) => jwt.sign({ sub, roles });
  return { app, models, token };
}

let n = 0;
export function projectMessage(data: Record<string, unknown>, messageId = `m-${++n}`) {
  return { messageId, type: 'project.published', version: 1, occurredAt: new Date().toISOString(), producer: 'exhibitor-service', data };
}
export function eventMessage(type: string, eventId: string, messageId = `e-${++n}`) {
  return { messageId, type, version: 1, occurredAt: new Date().toISOString(), producer: 'event-service', data: { eventId, organizationId: 'org-msa', title: eventId, startsAt: '2026-12-20T08:00:00Z', endsAt: '2026-12-21T18:00:00Z', capacity: 300 } };
}
