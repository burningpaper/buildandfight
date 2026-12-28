import { defineConfig, devices } from '@playwright/test';

/**
 * To run halves of the suite side by side, build once, then give each its own
 * port (and so its own saves): `E2E_PORT=8101 E2E_BUILT=1 playwright test ...`.
 */
const PORT = Number(process.env.E2E_PORT ?? 8099);
const DATA = `.e2e-data${process.env.E2E_PORT ? `/${PORT}` : ''}`;
const BUILD = process.env.E2E_BUILT ? '' : 'npx vite build --logLevel error && ';

/**
 * End-to-end tests run in WebKit (Safari's engine) against the real server,
 * with its saves in a throwaway folder that is wiped before each run.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: `test-results${process.env.E2E_PORT ? `/${PORT}` : ''}`,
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
    command: `rm -rf ${DATA} && ${BUILD}DATA_DIR=${DATA} PORT=${PORT} npx tsx server/index.ts`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
