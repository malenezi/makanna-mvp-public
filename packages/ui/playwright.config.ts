import { defineConfig } from '@playwright/test';

/** T-02-08: visual regression and in-browser axe checks for every story, in Arabic (RTL) and English (LTR). */
const localChrome = process.env.PW_CHROMIUM_PATH;
export default defineConfig({
  testDir: './visual',
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
  fullyParallel: true,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  // threshold tolerates anti-aliasing differences between the local and CI Chromium builds on Latin text.
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, threshold: 0.35, animations: 'disabled' },
  },
  use: {
    baseURL: 'http://127.0.0.1:6007',
    viewport: { width: 800, height: 600 },
    ...(localChrome ? { launchOptions: { executablePath: localChrome } } : {}),
  },
  webServer: {
    command: 'npx http-server storybook-static -p 6007 -s',
    url: 'http://127.0.0.1:6007/index.json',
    reuseExistingServer: !process.env.CI,
  },
});
