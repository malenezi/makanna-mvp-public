/**
 * Increment 1 journeys end to end (T-03-05, J-SK-1 steps 1–3, C1.1, C1.3, C1.8): real Keycloak with the
 * MAKANNA realm, the core API with PostgreSQL, and this web app. Arabic and English, with axe checks.
 * Synthetic accounts only.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  ADMIN,
  adminAccessToken,
  axe,
  signInOnKeycloak,
  codeFor,
  createKcUser,
  invite,
  kcUserByUsername,
  phone,
  seedEstablishment,
  sql,
  startSink,
  stopSink,
  totp,
} from './support';

// The idle-timeout run uses a web server with a very short timeout; these journeys use the normal one.
test.skip(!!process.env.JOURNEY_IDLE, 'idle-timeout run');

const EST = randomUUID();
let admin: string;

test.beforeAll(async () => {
  await startSink();
  seedEstablishment(EST, 'منشأة الاختبار التركيبية', 'Synthetic Test Establishment');
  admin = await adminAccessToken();
});
test.afterAll(() => stopSink());

test('a seeker opens the invitation, signs in with an SMS code, accepts and lands in the seeker experience (ar)', async ({
  page,
}) => {
  const mobile = phone(1);
  const link = await invite(admin, {
    role: 'seeker',
    channel: 'sms',
    contact: mobile.replace('+966', '0'),
  });
  expect(await kcUserByUsername(mobile)).toBeTruthy(); // account prepared at invitation, without a role

  await page.goto(link);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('دعوة للانضمام إلى مكنا');
  await expect(page.getByTestId('invitation-role')).toHaveText('باحث عن عمل');
  await axe(page);
  await page.screenshot({ path: 'test-results/journey/sh05-invitation-ar.png', fullPage: true });

  await page.getByRole('link', { name: 'متابعة لتسجيل الدخول' }).click();
  await signInOnKeycloak(page, mobile.replace('+966', '0'), mobile);

  // Back on SH-05, signed in: the account is shown masked, then the invitation is accepted.
  await expect(page).toHaveURL(new RegExp(`/ar/invitation/`));
  await expect(page.getByText(/•••• \d{3}/)).toBeVisible();
  await page.getByRole('button', { name: 'قبول الدعوة' }).click();

  await expect(page).toHaveURL(/\/ar\/seeker\?welcome=1$/);
  await expect(page.getByText('قُبلت الدعوة، وأُضيف دورك إلى حسابك.')).toBeVisible();
  await expect(page.getByRole('button', { name: /قائمة الحساب/ })).toContainText('••••');
  await axe(page);
  await page.screenshot({ path: 'test-results/journey/seeker-home-ar.png', fullPage: true });

  // Recorded in the platform and in the audit chain.
  const user = await kcUserByUsername(mobile);
  expect(sql(`SELECT role FROM core.role_bindings WHERE user_id = '${user!.id}'`)).toBe('seeker');
  expect(
    Number(
      sql(
        `SELECT count(*) FROM audit.events WHERE action = 'invitation.accepted' AND actor_id = '${user!.id}'`,
      ),
    ),
  ).toBe(1);

  // Another experience is refused on the server (SH-07 denied, HTTP 403).
  const denied = await page.goto('/ar/employer');
  expect(denied?.status()).toBe(403);
  await expect(page.getByText('لا تملك صلاحية الوصول إلى هذه الصفحة')).toBeVisible();

  // Signing out ends the Keycloak session too: the next visit asks for a code again.
  await page.goto('/ar/seeker');
  await page.getByRole('button', { name: /قائمة الحساب/ }).click();
  await page
    .getByRole('button', { name: 'تسجيل الخروج' })
    .or(page.getByRole('link', { name: 'تسجيل الخروج' }))
    .click();
  await expect(page).toHaveURL(/\/ar\?signedOut=1$/);
  await page.goto('/ar/seeker');
  await expect(page).toHaveURL(/\/realms\/makanna\//);
  await expect(page.locator('#identifier')).toBeVisible();
});

test('a forwarded link cannot be used by someone else; the invited HR officer accepts and lands in the employer experience (en)', async ({
  browser,
}) => {
  const hrEmail = `hr${phone(0).slice(-4)}@makanna.test`;
  const link = (
    await invite(admin, {
      role: 'employer_hr',
      channel: 'email',
      contact: hrEmail,
      establishmentId: EST,
    })
  ).replace('/ar/', '/en/');

  // A different signed-in person opens the forwarded link.
  const strangerPhone = phone(2);
  const strangerId = await createKcUser({ username: strangerPhone }, ['seeker']);
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await expect(stranger.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(stranger.getByTestId('invitation-role')).toHaveText('HR officer');
  await expect(stranger.getByText('Synthetic Test Establishment')).toBeVisible();
  await stranger.getByRole('link', { name: 'Continue to sign in' }).click();
  await signInOnKeycloak(stranger, strangerPhone);
  await stranger.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    stranger.getByRole('heading', { name: 'We could not find this invitation' }),
  ).toBeVisible();
  expect(
    sql(
      `SELECT payload->>'reason' FROM audit.events WHERE action = 'invitation.acceptance_refused' AND actor_id = '${strangerId}'`,
    ),
  ).toBe('contact_mismatch');
  expect(sql(`SELECT count(*) FROM core.role_bindings WHERE user_id = '${strangerId}'`)).toBe('0');

  // The invited person accepts by email code and lands in the employer experience of that establishment.
  const hr = await (await browser.newContext()).newPage();
  await hr.goto(link);
  await hr.getByRole('link', { name: 'Continue to sign in' }).click();
  await signInOnKeycloak(hr, hrEmail);
  await hr.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(hr).toHaveURL(/\/en\/employer\?welcome=1$/);
  await expect(hr.getByRole('button', { name: /Account menu/ })).toContainText('h***@makanna.test');
  await axe(hr);
  await hr.screenshot({ path: 'test-results/journey/employer-home-en.png', fullPage: true });
  const user = await kcUserByUsername(hrEmail);
  expect(sql(`SELECT establishment_id FROM core.role_bindings WHERE user_id = '${user!.id}'`)).toBe(
    EST,
  );
  const denied = await hr.goto('/en/review');
  expect(denied?.status()).toBe(403);
});

test('without a session every experience redirects to sign-in, keeping the destination', async ({
  page,
}) => {
  for (const path of ['/ar/seeker/privacy', '/en/employer/vacancies', '/ar/review']) {
    const res = await page.request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const loc = new URL(res.headers().location!, 'http://localhost:3000');
    expect(loc.pathname).toBe('/api/auth/sign-in');
    expect(loc.searchParams.get('next')).toBe(path);
  }
});

test('an administrator signs in with code and TOTP, lands on the read-only ranked lists and is not routed into user experiences (ar)', async ({
  page,
}) => {
  await page.goto('/api/auth/sign-in?locale=ar');
  await signInOnKeycloak(page, ADMIN.username);
  // Keycloak refuses a TOTP code twice; the scripted sign-in may have used this window's code.
  await page.waitForTimeout(30_000 - (Date.now() % 30_000) + 500);
  await page.locator('#otp').fill(totp(ADMIN.secret));
  await page.locator('#kc-login').click();
  // D-25: administrators land on the read-only ranked lists until the administration host (T-09-01).
  await expect(page).toHaveURL(/\/ar\/admin$/);
  await expect(
    page.getByRole('heading', { name: 'القوائم المرتبة بانتظار المراجعة' }),
  ).toBeVisible();
  expect((await page.goto('/ar/review'))?.status()).toBe(403);
  expect((await page.goto('/ar/seeker'))?.status()).toBe(403);
});

test('invalid invitation links show the explanation state (ar)', async ({ page }) => {
  await page.goto('/ar/invitation/not-a-real-token-but-long-enough');
  await expect(page.getByRole('heading', { name: 'تعذّر العثور على الدعوة' })).toBeVisible();
  await axe(page);
});
