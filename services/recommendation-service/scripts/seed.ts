// Demo data for recommendation_db. Safe to run many times (upsert).
// Usage: npm run seed      (reads MONGODB_URI / MONGODB_DB_NAME from .env)
//
// Why a separate seed? In normal use this catalog fills itself from project.published messages.
// exhibitor-service's seed writes projects straight into exhibitor_db (no messages), so this
// script mirrors the same 12 published projects (same ids) to keep both services in sync for the demo.
import { existsSync } from 'fs';
import mongoose from 'mongoose';
import { CatalogProjectSchema, EventRefSchema } from '../src/catalog/schemas';
import { InteractionSchema } from '../src/interactions/interaction.schema';
import { InterestProfileSchema } from '../src/interests/interest-profile.schema';

if (existsSync('.env')) process.loadEnvFile('.env');
const EVENT = 'evt-deepminds-2026';
const ORG = 'org-msa';
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

export const CATALOG = [
  {"projectId": "9c18e6e28debfafa465b6c01", "title": "WattWise", "summary": "An AI energy coach that predicts household waste and suggests one simple action a day.", "category": "sustainability", "tags": ["ai", "energy", "iot"], "days": 0},
  {"projectId": "830eb172e24b42a100620d42", "title": "LifeLink AAC", "summary": "Touchless patient-to-nurse communication using head gestures and large-icon boards.", "category": "health", "tags": ["accessibility", "computer-vision", "hci"], "days": 1},
  {"projectId": "9d0065d0985f4606a4bccd2f", "title": "Chance Hunters Booth", "summary": "A campus kiosk that matches students with internships, clubs and scholarships.", "category": "edtech", "tags": ["kiosk", "recommendation", "students"], "days": 2},
  {"projectId": "4717a4da4148552725c7751e", "title": "AquaSense", "summary": "Low-cost soil-moisture sensors that tell farmers exactly when to irrigate.", "category": "iot", "tags": ["iot", "agriculture", "water"], "days": 3},
  {"projectId": "c8dddfc2805dcab90bd84318", "title": "Sign2Text", "summary": "Real-time Egyptian Sign Language to Arabic text on a normal laptop camera.", "category": "ai", "tags": ["computer-vision", "accessibility", "arabic"], "days": 1},
  {"projectId": "e2f79c0248e0207ec2295f62", "title": "MicroSave", "summary": "Round-up savings wallet for students with weekly goals and spending insights.", "category": "fintech", "tags": ["payments", "students", "analytics"], "days": 4},
  {"projectId": "d150a653f589e1a51a0d4136", "title": "StudyMate", "summary": "An Arabic/English study assistant that turns lecture PDFs into quizzes and flashcards.", "category": "edtech", "tags": ["ai", "nlp", "arabic", "students"], "days": 2},
  {"projectId": "2bd0f7da3922fc886df6eb15", "title": "GreenRoute", "summary": "Carpool matching for university commuters that tracks the CO₂ you saved.", "category": "sustainability", "tags": ["mobility", "climate", "students"], "days": 5},
  {"projectId": "d73a4bd4e1584bd795e8d502", "title": "PulseGuard", "summary": "A wearable that warns elderly users and their families about irregular heart rhythms.", "category": "health", "tags": ["iot", "wearables", "ai"], "days": 3},
  {"projectId": "070584f7c15ae1e0f4a0ab28", "title": "FraudLens", "summary": "Explainable anomaly detection for mobile-wallet transactions.", "category": "fintech", "tags": ["ai", "security", "payments"], "days": 6},
  {"projectId": "ffe3ce45e1c619030e9d1093", "title": "SmartLab", "summary": "Occupancy and air-quality sensors that book university labs automatically.", "category": "iot", "tags": ["iot", "energy", "campus"], "days": 2},
  {"projectId": "82e56e03607f07a9f2104a2a", "title": "VisionCart", "summary": "Grocery checkout that recognises fruit and vegetables without barcodes.", "category": "ai", "tags": ["computer-vision", "retail"], "days": 7}
];

export const PROFILES = [
  { userId: 'test-visitor-1', categories: ['ai', 'health'], tags: ['accessibility', 'computer-vision'] },
  { userId: 'test-visitor-2', categories: ['sustainability', 'iot'], tags: ['energy', 'water'] },
];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is missing – create .env from .env.example first');
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB_NAME ?? 'recommendation_db' });
  const Catalog = mongoose.model('CatalogProject', CatalogProjectSchema);
  const Events = mongoose.model('EventRef', EventRefSchema);
  const Profiles = mongoose.model('InterestProfile', InterestProfileSchema);
  const Interactions = mongoose.model('Interaction', InteractionSchema);

  await Events.updateOne({ eventId: EVENT }, { $set: { eventId: EVENT, title: 'Deep Minds 2026', status: 'published' } }, { upsert: true });
  for (const p of CATALOG) {
    const { days, ...rest } = p;
    await Catalog.updateOne({ projectId: p.projectId }, { $set: { ...rest, eventId: EVENT, organizationId: ORG, publishedAt: daysAgo(days) } }, { upsert: true });
  }
  console.log(`✓ ${CATALOG.length} projects in project_catalog`);
  for (const p of PROFILES) await Profiles.updateOne({ userId: p.userId }, { $set: p }, { upsert: true });
  console.log(`✓ ${PROFILES.length} interest profiles (npm run token → test-visitor-1)`);

  // a few views from the last hours so "Trending" is not empty
  const hour = new Date().toISOString().slice(0, 13);
  const views = [[0, 6], [1, 4], [4, 3], [8, 2]] as const; // [catalog index, viewers]
  for (const [i, viewers] of views) {
    for (let v = 1; v <= viewers; v++) {
      await Interactions.updateOne(
        { userId: `seed-viewer-${v}`, projectId: CATALOG[i].projectId, type: 'view', bucket: hour },
        { $setOnInsert: { createdAt: new Date() } },
        { upsert: true },
      );
    }
  }
  console.log('✓ demo views for trending');
  console.log('\nDone. Next: npm run start:dev → http://localhost:4010/docs');
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (e) => {
    console.error('Seed failed:', e.message);
    await mongoose.disconnect();
    process.exit(1);
  });
}
