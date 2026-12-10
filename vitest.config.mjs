import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Tests import `@stayhub/db`; resolve it to source so a clean checkout does not
// need the package to be built first (same mapping as apps/api/tsconfig.json).
export default defineConfig({
  resolve: {
    alias: {
      '@stayhub/db': fileURLToPath(new URL('./packages/db/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.{ts,tsx,mjs}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/out/**',
      '**/coverage/**',
      '**/*.int.test.ts',
    ],
  },
});
