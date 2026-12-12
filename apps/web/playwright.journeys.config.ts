import { defineConfig } from '@playwright/test';

/**
 * Increment journeys against the running stack (Keycloak, core API, PostgreSQL, this app on port 3000,
 * which the realm's redirect URIs allow). CI starts the services; locally start them first.
 */
const localChrome = process.env.PW_CHROMIUM_PATH;
export default defineConfig({
  testDir: './e2e-journeys',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    viewport: { width: 1100, height: 800 },
    // CI keeps a video of each journey as the recorded demonstration (artifact increment-1-journeys).
    video: process.env.CI ? 'on' : 'off',
    ...(localChrome ? { launchOptions: { executablePath: localChrome } } : {}),
  },
});
