import { defineConfig } from 'playwright/test';

export default defineConfig({
  testDir: './tests/e2e-server',
  timeout: 60000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:3101',
    headless: true,
    channel: process.platform === 'win32' ? 'chrome' : undefined,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node scripts/test-server-start.mjs',
    url: 'http://127.0.0.1:3101/api/health',
    reuseExistingServer: false,
    timeout: 30000
  }
});
