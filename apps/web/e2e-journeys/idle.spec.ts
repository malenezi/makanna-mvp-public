/**
 * Idle timeout (C1.3, SH-07) on the real stack. Run with the web server started with
 * SESSION_IDLE_MINUTES=0.1 (6 seconds) and JOURNEY_IDLE=1; the normal journeys skip this file.
 */
import { expect, test, type Page } from '@playwright/test';
import { codeFor, createKcUser, phone, startSink, stopSink } from './support';

test.skip(!process.env.JOURNEY_IDLE, 'needs the short-idle web server (JOURNEY_IDLE=1)');

test.beforeAll(async () => {
  await startSink();
});
test.afterAll(() => stopSink());

async function signIn(page: Page, username: string) {
  await page.goto('/ar/seeker');
  await page.waitForURL(/\/realms\/makanna\//);
  const t0 = Date.now();
  await page.locator('#identifier').fill(username);
  await page.locator('#kc-otp-send').click();
  await page.locator('#code').fill(await codeFor(username, t0));
  await page.locator('#kc-otp-verify').click();
  await page.waitForURL(/\/ar\/seeker$/);
}

test('the page warns before the end and moves to «انتهت جلستك» when idle', async ({ page }) => {
  const u = phone(6);
  await createKcUser({ username: u }, ['seeker']);
  await signIn(page, u);
  await expect(page.getByRole('alertdialog', { name: 'ستنتهي جلستك قريبًا' })).toBeVisible();
  await page.waitForURL(/\/ar\/session-expired$/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'انتهت جلستك' })).toBeVisible();
});

test('the server refuses an idle session even without the page script', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  const u = phone(7);
  await createKcUser({ username: u }, ['seeker']);
  // Sign in with scripts off: the Keycloak forms still work as plain HTML forms.
  await signIn(page, u);
  await page.waitForTimeout(7_000);
  const res = await page.request.get('/ar/seeker/profile', { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toContain('/ar/session-expired');
});
