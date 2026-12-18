// Prints a TEST JWT so you can try protected routes before the team's Auth Service exists.
// Usage:  npm run token                          → exhibitor  (sub test-exhibitor-1)
//         npm run token -- organizer             → organizer of org-msa (same org as Omar's seed events)
//         npm run token -- visitor               → visitor
//         npm run token -- exhibitor student-7   → another exhibitor
// Paste the printed token into Swagger → Authorize. Never use this in production.
import { JwtService } from '@nestjs/jwt';
import { existsSync } from 'fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const secret = process.env.JWT_SECRET;
if (!secret) {
  console.error('JWT_SECRET is missing – create .env from .env.example first.');
  process.exit(1);
}
const [role = 'exhibitor', sub = `test-${role}-1`, organizationId = 'org-msa'] = process.argv.slice(2);
const payload = { sub, email: `${sub}@orquestra.test`, roles: [role], organizationId };
const token = new JwtService({ secret }).sign(payload, { expiresIn: '7d' });
console.log('Payload:', JSON.stringify(payload));
console.log('\nBearer token (valid 7 days):\n');
console.log(token);
