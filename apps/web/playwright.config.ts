import { defineConfig } from '@playwright/test';

/** T-02-11/T-02-12: prototype journeys end to end, with axe and direction checks, in Arabic and English. */
const localChrome = process.env.PW_CHROMIUM_PATH;
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3200',
    viewport: { width: 1100, height: 800 },
    ...(localChrome ? { launchOptions: { executablePath: localChrome } } : {}),
  },
  webServer: {
    command: 'pnpm exec next start -p 3200',
    url: 'http://127.0.0.1:3200/ar',
    reuseExistingServer: !process.env.CI,
  },
});
