// Demo data for recommendation_db (PostgreSQL). Safe to run many times (fixed UUIDs + upsert).
// Usage: npm run seed      (reads DATABASE_URL from .env)
//
// Why a separate seed? In normal use this catalog fills itself from project.published messages.
// exhibitor-service's seed writes projects straight into exhibitor_db (no messages), so this
// script mirrors the same 12 published projects (same deterministic UUIDs) to keep both services in sync for the demo.
import { PrismaPg } from '@prisma/adapter-pg';
import { createHash } from 'crypto';
import { existsSync } from 'fs';
import { PrismaClient } from '../src/generated/prisma/client';

if (existsSync('.env')) process.loadEnvFile('.env');
const EVENT = 'evt-deepminds-2026';
const ORG = 'org-msa';

/** Deterministic UUID from a readable key — must match exhibitor-service/scripts/seed.ts. */
export const uuidFor = (key: string): string => {
  const h = createHash('sha1').update(key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

const SEED_PROJECTS = [
  { title: 'WattWise', summary: 'An AI energy coach that predicts household waste and suggests one simple action a day.', category: 'sustainability', tags: ['ai', 'energy', 'iot'], days: 0 },
  { title: 'LifeLink AAC', summary: 'Touchless patient-to-nurse communication using head gestures and large-icon boards.', category: 'health', tags: ['accessibility', 'computer-vision', 'hci'], days: 1 },
  { title: 'Chance Hunters Booth', summary: 'A campus kiosk that matches students with internships, clubs and scholarships.', category: 'edtech', tags: ['kiosk', 'recommendation', 'students'], days: 2 },
  { title: 'AquaSense', summary: 'Low-cost soil-moisture sensors that tell farmers exactly when to irrigate.', category: 'iot', tags: ['iot', 'agriculture', 'water'], days: 3 },
  { title: 'Sign2Text', summary: 'Real-time Egyptian Sign Language to Arabic text on a normal laptop camera.', category: 'ai', tags: ['computer-vision', 'accessibility', 'arabic'], days: 1 },
  { title: 'MicroSave', summary: 'Round-up savings wallet for students with weekly goals and spending insights.', category: 'fintech', tags: ['payments', 'students', 'analytics'], days: 4 },
  { title: 'StudyMate', summary: 'An Arabic/English study assistant that turns lecture PDFs into quizzes and flashcards.', category: 'edtech', tags: ['ai', 'nlp', 'arabic', 'students'], days: 2 },
  { title: 'GreenRoute', summary: 'Carpool matching for university commuters that tracks the CO₂ you saved.', category: 'sustainability', tags: ['mobility', 'climate', 'students'], days: 5 },
  { title: 'PulseGuard', summary: 'A wearable that warns elderly users and their families about irregular heart rhythms.', category: 'health', tags: ['iot', 'wearables', 'ai'], days: 3 },
  { title: 'FraudLens', summary: 'Explainable anomaly detection for mobile-wallet transactions.', category: 'fintech', tags: ['ai', 'security', 'payments'], days: 6 },
  { title: 'SmartLab', summary: 'Occupancy and air-quality sensors that book university labs automatically.', category: 'iot', tags: ['iot', 'energy', 'campus'], days: 2 },
  { title: 'VisionCart', summary: 'Grocery checkout that recognises fruit and vegetables without barcodes.', category: 'ai', tags: ['computer-vision', 'retail'], days: 7 },
];

export const CATALOG = SEED_PROJECTS.map((p) => ({ ...p, projectId: uuidFor(`project:${p.title}`) }));

export const PROFILES = [
  { userId: 'test-visitor-1', categories: ['ai', 'health'], tags: ['accessibility', 'computer-vision'] },
  { userId: 'test-visitor-2', categories: ['sustainability', 'iot'], tags: ['energy', 'water'] },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is missing – create .env from .env.example first');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await prisma.eventRef.upsert({
      where: { eventId: EVENT },
      create: { eventId: EVENT, title: 'Deep Minds 2026', status: 'published' },
      update: { title: 'Deep Minds 2026', status: 'published' },
    });
    for (const p of CATALOG) {
      const { days, ...rest } = p;
      const fields = { eventId: EVENT, organizationId: ORG, title: rest.title, summary: rest.summary, category: rest.category, tags: rest.tags, publishedAt: daysAgo(days) };
      await prisma.catalogProject.upsert({ where: { projectId: p.projectId }, create: { projectId: p.projectId, ...fields }, update: fields });
    }
    console.log(`✓ ${CATALOG.length} projects in project_catalog`);
    for (const p of PROFILES) {
      await prisma.interestProfile.upsert({
        where: { userId: p.userId },
        create: { userId: p.userId, categories: p.categories, tags: p.tags },
        update: { categories: p.categories, tags: p.tags },
      });
    }
    console.log(`✓ ${PROFILES.length} interest profiles (npm run token → test-visitor-1)`);

    // a few views from the last hours so "Trending" is not empty
    const hour = new Date().toISOString().slice(0, 13);
    const views = [[0, 6], [1, 4], [4, 3], [8, 2]] as const; // [catalog index, viewers]
    for (const [i, viewers] of views) {
      for (let v = 1; v <= viewers; v++) {
        const bucket = { userId: `seed-viewer-${v}`, projectId: CATALOG[i].projectId, type: 'view' as const, bucket: hour };
        await prisma.interaction.upsert({
          where: { userId_projectId_type_bucket: bucket },
          create: bucket,
          update: {},
        });
      }
    }
    console.log('✓ demo views for trending');
    console.log('\nDone. Next: npm run start:dev → http://localhost:4010/docs');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error('Seed failed:', e.message);
    process.exit(1);
  });
}
