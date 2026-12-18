import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Runtime connections use DATABASE_URL (pooled on Neon). Prisma CLI commands (migrations)
// prefer DIRECT_URL when it is set, matching Neon's direct (non-pooled) connection requirement.
const url = process.env.DIRECT_URL || process.env.DATABASE_URL || '';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url },
});
