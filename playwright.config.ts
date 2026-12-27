import { defineConfig, devices } from '@playwright/test';

const PORT = 8099;

/**
 * End-to-end tests run in WebKit (Safari's engine) against the real server,
 * with its saves in a throwaway folder that is wiped before each run.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Safari'],
    viewport: { width: 1194, height: 834 },
    hasTouch: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'webkit', use: { browserName: 'webkit' } }],
  webServer: {
    command: `rm -rf .e2e-data && npx vite build --logLevel error && DATA_DIR=.e2e-data PORT=${PORT} npx tsx server/index.ts`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
