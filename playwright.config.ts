import { defineConfig } from '@playwright/test';

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: isCI ? 1 : 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : {
        command: isCI
          ? 'pnpm --filter @stayhub/web start --port 3000'
          : 'pnpm --filter @stayhub/web dev --port 3000',
        url: 'http://localhost:3000/en',
        reuseExistingServer: !isCI,
        timeout: 120_000,
      },
});
