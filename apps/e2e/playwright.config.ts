import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, CLIENT_PORT, JWT_SECRET, SERVER_PORT, testDatabaseUrl } from './env.js';

const serverUrl = `http://localhost:${SERVER_PORT}`;

export default defineConfig({
  testDir: './tests',
  // One shared test database, so tests run one at a time, in order.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    { name: 'setup', testMatch: /setup\.ts/ },
    {
      name: 'chromium',
      testMatch: /.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      // Prepares the ems_test database first, then starts the API server on its own port.
      command: 'npx tsx prepare-db.ts && npm run dev -w @ems/server',
      url: `${serverUrl}/api/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: testDatabaseUrl(),
        SERVER_PORT: String(SERVER_PORT),
        CORS_ORIGINS: BASE_URL,
        JWT_ACCESS_SECRET: JWT_SECRET,
      },
    },
    {
      command: `npm run dev -w @ems/client -- --port ${CLIENT_PORT} --strictPort`,
      url: BASE_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      env: { EMS_API_URL: serverUrl },
    },
  ],
});
