import { defineConfig, devices } from '@playwright/test';

const liveFrontendUrl =
  process.env.LIVE_FRONTEND_URL?.trim().replace(/\/+$/, '') || 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/live.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: liveFrontendUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
