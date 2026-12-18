// Demo data for exhibitor_db. Safe to run many times (fixed ids + upsert).
// Usage: npm run seed      (reads MONGODB_URI / MONGODB_DB_NAME from .env)
// Matches Omar's seed: event "evt-deepminds-2026" of organization "org-msa".
import { createHash } from 'crypto';
import { existsSync } from 'fs';
import mongoose from 'mongoose';
import { CategorySchema } from '../src/categories/category.schema';
import { ExhibitorSchema } from '../src/exhibitors/exhibitor.schema';
import { ProjectSchema, ProjectStatus } from '../src/projects/schemas';

if (existsSync('.env')) process.loadEnvFile('.env');
const EVENT = 'evt-deepminds-2026';
const ORG = 'org-msa';
const id = (key: string) => createHash('md5').update(key).digest('hex').slice(0, 24);
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

export const CATEGORIES = [
  { name: 'AI', description: 'Machine learning, computer vision and language models' },
  { name: 'Sustainability', description: 'Energy, climate, water and green tech' },
  { name: 'Health', description: 'Digital health, accessibility and wellbeing' },
  { name: 'FinTech', description: 'Payments, banking and financial inclusion' },
  { name: 'EdTech', description: 'Learning tools for students and teachers' },
  { name: 'IoT', description: 'Sensors, devices and smart spaces' },
];

type P = { title: string; summary: string; category: string; tags: string[]; team: string[]; github?: string; status?: ProjectStatus; owner?: string; days?: number };
export const PROJECTS: P[] = [
  { title: 'WattWise', summary: 'An AI energy coach that predicts household waste and suggests one simple action a day.', category: 'sustainability', tags: ['ai', 'energy', 'iot'], team: ['Mazen W.', 'Yahia H.'], github: 'https://github.com/orquestra-demo/wattwise', days: 0, owner: 'test-exhibitor-1' },
  { title: 'LifeLink AAC', summary: 'Touchless patient-to-nurse communication using head gestures and large-icon boards.', category: 'health', tags: ['accessibility', 'computer-vision', 'hci'], team: ['Nour A.', 'Hana S.'], days: 1 },
  { title: 'Chance Hunters Booth', summary: 'A campus kiosk that matches students with internships, clubs and scholarships.', category: 'edtech', tags: ['kiosk', 'recommendation', 'students'], team: ['Omar K.', 'Salma T.'], days: 2 },
  { title: 'AquaSense', summary: 'Low-cost soil-moisture sensors that tell farmers exactly when to irrigate.', category: 'iot', tags: ['iot', 'agriculture', 'water'], team: ['Youssef R.'], days: 3 },
  { title: 'Sign2Text', summary: 'Real-time Egyptian Sign Language to Arabic text on a normal laptop camera.', category: 'ai', tags: ['computer-vision', 'accessibility', 'arabic'], team: ['Mariam F.', 'Ali N.'], days: 1 },
  { title: 'MicroSave', summary: 'Round-up savings wallet for students with weekly goals and spending insights.', category: 'fintech', tags: ['payments', 'students', 'analytics'], team: ['Karim E.'], days: 4 },
  { title: 'StudyMate', summary: 'An Arabic/English study assistant that turns lecture PDFs into quizzes and flashcards.', category: 'edtech', tags: ['ai', 'nlp', 'arabic', 'students'], team: ['Farida M.', 'Hassan B.'], days: 2 },
  { title: 'GreenRoute', summary: 'Carpool matching for university commuters that tracks the CO₂ you saved.', category: 'sustainability', tags: ['mobility', 'climate', 'students'], team: ['Laila G.'], days: 5 },
  { title: 'PulseGuard', summary: 'A wearable that warns elderly users and their families about irregular heart rhythms.', category: 'health', tags: ['iot', 'wearables', 'ai'], team: ['Ahmed Z.', 'Dina R.'], days: 3 },
  { title: 'FraudLens', summary: 'Explainable anomaly detection for mobile-wallet transactions.', category: 'fintech', tags: ['ai', 'security', 'payments'], team: ['Mostafa I.'], days: 6 },
  { title: 'SmartLab', summary: 'Occupancy and air-quality sensors that book university labs automatically.', category: 'iot', tags: ['iot', 'energy', 'campus'], team: ['Rana H.', 'Tarek S.'], days: 2 },
  { title: 'VisionCart', summary: 'Grocery checkout that recognises fruit and vegetables without barcodes.', category: 'ai', tags: ['computer-vision', 'retail'], team: ['Nada K.'], days: 7 },
  // waiting for the organizer in the review queue
  { title: 'EcoPack', summary: 'Recommends the smallest sustainable packaging for e-commerce orders.', category: 'sustainability', tags: ['logistics', 'climate'], team: ['Habiba O.'], status: ProjectStatus.Submitted },
  { title: 'MediQueue', summary: 'Live clinic queue estimates sent by SMS to patients waiting outside.', category: 'health', tags: ['sms', 'queues'], team: ['Seif A.'], status: ProjectStatus.Submitted },
  { title: 'CodeBuddy', summary: 'Pairs first-year programming students with senior mentors by skill gaps.', category: 'edtech', tags: ['students', 'recommendation'], team: ['Malak E.'], status: ProjectStatus.Submitted },
  // a draft owned by the default test exhibitor (npm run token)
  { title: 'Orquestra Lens', summary: 'Draft: AR wayfinding to exhibition booths.', category: 'ai', tags: ['ar', 'navigation'], team: ['Mazen W.'], status: ProjectStatus.Draft, owner: 'test-exhibitor-1' },
];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is missing – create .env from .env.example first');
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME ?? 'exhibitor_db' });
  const Category = mongoose.model('Category', CategorySchema);
  const Project = mongoose.model('Project', ProjectSchema);
  const Exhibitor = mongoose.model('Exhibitor', ExhibitorSchema);

  for (const c of CATEGORIES) {
    const slug = c.name.toLowerCase();
    await Category.updateOne({ eventId: EVENT, slug }, { $set: { ...c, eventId: EVENT, slug } }, { upsert: true });
  }
  console.log(`✓ ${CATEGORIES.length} categories for ${EVENT}`);

  await Exhibitor.updateOne(
    { userId: 'test-exhibitor-1' },
    { $set: { userId: 'test-exhibitor-1', organizationId: ORG, displayName: 'Team WattWise', bio: 'Final-year Software Engineering students at MSA University.', contactEmail: 'wattwise@orquestra.test' } },
    { upsert: true },
  );

  for (const [i, p] of PROJECTS.entries()) {
    const status = p.status ?? ProjectStatus.Published;
    const published = status === ProjectStatus.Published;
    await Project.updateOne(
      { _id: id(`project:${p.title}`) },
      {
        $set: {
          eventId: EVENT,
          organizationId: status === ProjectStatus.Draft ? undefined : ORG,
          ownerId: p.owner ?? `seed-exhibitor-${i + 1}`,
          title: p.title,
          summary: p.summary,
          description: `${p.summary} Built by ${p.team.join(', ')} for Deep Minds 2026.`,
          category: p.category,
          tags: p.tags,
          teamMembers: p.team.map((name) => ({ name })),
          githubRepoUrl: p.github,
          status,
          submittedAt: status === ProjectStatus.Draft ? undefined : daysAgo((p.days ?? 1) + 2),
          publishedAt: published ? daysAgo(p.days ?? 1) : undefined,
          pushCount: 0,
        },
        $setOnInsert: p.github ? { webhookSecret: createHash('sha256').update(`secret:${p.title}`).digest('hex').slice(0, 48) } : {},
      },
      { upsert: true },
    );
    console.log(`✓ ${status.padEnd(9)} ${id(`project:${p.title}`)}  ${p.title}`);
  }
  console.log('\nDone. Next: npm run start:dev → http://localhost:4009/docs');
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (e) => {
    console.error('Seed failed:', e.message);
    await mongoose.disconnect();
    process.exit(1);
  });
}
