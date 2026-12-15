import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { CLIENT_URL, SERVER_URL } from './constants';

export default defineConfig({
  testDir: '../../features',
  testMatch: '**/e2e.test.ts',
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  outputDir: '../../../test-results',
  reporter: [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder: fileURLToPath(new URL('../../../playwright-report', import.meta.url)),
      },
    ],
  ],
  use: {
    baseURL: CLIENT_URL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    cwd: fileURLToPath(new URL('../../../', import.meta.url)),
    command: 'pnpm exec webpack serve --config webpack.e2e.js',
    url: CLIENT_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      E2E_API_URL: SERVER_URL,
      API_BASE_URL: CLIENT_URL,
    },
  },
});
