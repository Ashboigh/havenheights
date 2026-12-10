import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { defineConfig } from 'prisma/config';

// Prisma CLI configuration. The application and migration runner load the
// repository .env themselves; Prisma CLI commands only need DATABASE_URL for
// commands that connect, so keep a local default for `prisma generate`.
const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://stayhub:stayhub@localhost:5432/stayhub',
  },
});
