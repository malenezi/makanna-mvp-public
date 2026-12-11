import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Optional: R1_SHOTS=<dir> saves a full-page screenshot of every screen checked (R1 evidence).
const SHOTS = process.env.R1_SHOTS;
let shot = 0;

/**
 * Walks every step of J-EM-1, J-EM-2, J-RV-1, J-SK-1, J-EM-3 and J-SK-2 in the prototype, as one
 * connected story, and runs axe (WCAG 2.1 AA) plus a direction check on every screen visited.
 */
const visited: string[] = [];

async function check(page: Page, locale: 'ar' | 'en'): Promise<void> {
  await page.waitForLoadState('networkidle');
  // Titles of client-side navigations arrive with the streamed metadata.
  await expect(page).toHaveTitle(/\S/);
  expect(await page.locator('html').getAttribute('dir')).toBe(locale === 'ar' ? 'rtl' : 'ltr');
  await expect(
    page
      .getByText(locale === 'ar' ? 'نموذج واجهات تفاعلي' : 'Interactive interface prototype')
      .first(),
  ).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(
    axe.violations.map(
      (v) => `${page.url()} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    ),
  ).toEqual([]);
  visited.push(new URL(page.url()).pathname);
  if (SHOTS) {
    const name = new URL(page.url()).pathname.replace(/^\//, '').replace(/\//g, '_') || 'root';
    shot += 1;
    await page.screenshot({
      path: `${SHOTS}/${String(shot).padStart(2, '0')}-${name}.png`,
      fullPage: true,
    });
  }
}

async function go(page: Page, path: string, locale: 'ar' | 'en'): Promise<void> {
  await page.goto(path);
  await check(page, locale);
}

for (const locale of ['ar', 'en'] as const) {
  const T =
    locale === 'ar'
      ? {
          submitReg: 'إرسال التسجيل',
          activate: 'محاكاة التفعيل من المشرف',
          extract: 'استخلاص المهارات والتصنيف',
          confirmClass: 'تأكيد التصنيف والمهارات',
          publish: 'نشر الوظيفة',
          approve: 'اعتماد',
          reason: 'يطابق المهارات الأساسية',
          confirm: 'تأكيد',
          addPool: 'إضافة مرشح من المخزون',
          add: 'إضافة',
          publishList: 'نشر القائمة المعتمدة',
          continue: 'متابعة',
          sendCode: 'إرسال الرمز',
          verify: 'التحقق',
          saveChoices: 'حفظ الاختيارات',
          uploadCv: 'رفع السيرة الذاتية',
          simulate: 'محاكاة رفع ملف تجريبي',
          reviewSkills: 'مراجعة المهارات',
          confirmSkills: 'تأكيد المهارات',
          open: 'فتح',
          propose: 'اقتراح مواعيد المقابلة',
          chooseSlot: 'اختيار موعد المقابلة',
          confirmSlot: 'تأكيد الموعد',
          recordInterview: 'تسجيل إجراء المقابلة',
          issueOffer: 'إصدار عرض',
          respond: 'الرد على العرض',
          accept: 'قبول العرض',
          confirmJoining: 'تأكيد المباشرة',
          joined: 'باشر العمل',
          evidence: 'عرض الأدلة',
        }
      : {
          submitReg: 'Submit registration',
          activate: 'Simulate admin activation',
          extract: 'Extract skills and classification',
          confirmClass: 'Confirm classification and skills',
          publish: 'Publish vacancy',
          approve: 'Approve',
          reason: 'Meets required skills',
          confirm: 'Confirm',
          addPool: 'Add candidate from pool',
          add: 'Add',
          publishList: 'Publish approved list',
          continue: 'Continue',
          sendCode: 'Send code',
          verify: 'Verify',
          saveChoices: 'Save choices',
          uploadCv: 'Upload CV',
          simulate: 'Simulate a sample upload',
          reviewSkills: 'Review skills',
          confirmSkills: 'Confirm skills',
          open: 'Open',
          propose: 'Propose interview times',
          chooseSlot: 'Choose interview time',
          confirmSlot: 'Confirm time',
          recordInterview: 'Record interview held',
          issueOffer: 'Issue offer',
          respond: 'Respond to offer',
          accept: 'Accept offer',
          confirmJoining: 'Confirm joining',
          joined: 'Joined',
          evidence: 'View evidence',
        };
  const P = (...parts: string[]) => ['', locale, 'prototype', ...parts].join('/');
  const click = async (page: Page, name: string) => {
    await page.getByRole('button', { name, exact: true }).first().click();
  };
  const link = async (page: Page, name: string) => {
    await page.getByRole('link', { name, exact: true }).first().click();
  };

  test(`connected journeys · ${locale}`, async ({ page }) => {
    test.setTimeout(180_000);
    await go(page, P(), locale);

    // J-EM-1 register and activate
    await go(page, P('employer', 'register'), locale);
    await click(page, T.submitReg);
    await page.waitForURL(/pending$/);
    await check(page, locale);
    await click(page, T.activate);
    await page.waitForURL(/employer$/);
    await check(page, locale);

    // J-EM-2 vacancy
    await go(page, P('employer', 'vacancies', 'new'), locale);
    await click(page, T.extract);
    await page.waitForURL(/classification/);
    await check(page, locale);
    await click(page, T.confirmClass);
    await page.waitForURL(/vacancies\/v1$/);
    await click(page, T.publish);
    await check(page, locale);

    // J-RV-1 review: approve three, add one from pool, publish
    await go(page, P('review'), locale);
    await go(page, P('review', 'v1'), locale);
    await page.getByRole('button', { name: T.evidence }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await check(page, locale);
    await page.keyboard.press('Escape');
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: T.approve, exact: true }).nth(i).click();
      await page.getByRole('radio', { name: T.reason }).check();
      await page.getByRole('dialog').getByRole('button', { name: T.confirm, exact: true }).click();
    }
    await click(page, T.addPool);
    await page.getByRole('dialog').getByRole('button', { name: T.add, exact: true }).click();
    await click(page, T.publishList);
    // R1 F-05: the publish dialog names candidates left without a decision.
    await expect(page.getByRole('dialog')).toContainText(
      locale === 'ar' ? 'بقي مرشحان بلا قرار' : '2 candidates have no decision',
    );
    await page.getByRole('dialog').getByRole('button', { name: T.publishList }).click();
    await check(page, locale);
    await go(page, P('review', 'history'), locale);

    // J-SK-1 onboarding
    await go(page, P('seeker', 'invite'), locale);
    // R1 F-01: sign-in screens carry the brand header and a language switch.
    await expect(
      page.getByRole('banner').getByRole('link', { name: locale === 'ar' ? 'English' : 'العربية' }),
    ).toHaveAttribute('href', `/${locale === 'ar' ? 'en' : 'ar'}/prototype/seeker/invite`);
    await link(page, T.continue);
    await page.waitForURL(/sign-in$/);
    await check(page, locale);
    await click(page, T.sendCode);
    await page.waitForURL(/otp$/);
    await check(page, locale);
    await page.getByRole('textbox').first().click();
    await page.keyboard.type('123456');
    await click(page, T.verify);
    await page.waitForURL(/consents/);
    await check(page, locale);
    for (const sw of await page.getByRole('switch').all()) await sw.click();
    await click(page, T.saveChoices);
    await page.waitForURL(/seeker$/);
    await check(page, locale);
    await link(page, T.uploadCv);
    await click(page, T.simulate);
    await page.getByRole('link', { name: T.reviewSkills }).waitFor({ timeout: 10_000 });
    await check(page, locale);
    await link(page, T.reviewSkills);
    await page.waitForURL(/skills$/);
    await check(page, locale);
    await click(page, T.confirmSkills);
    await page.waitForURL(/seeker$/);
    await go(page, P('seeker', 'profile'), locale);
    await go(page, P('seeker', 'privacy'), locale);

    // J-EM-3 + J-SK-2, alternating
    await go(page, P('employer', 'vacancies', 'v1'), locale);
    await go(page, P('employer', 'vacancies', 'v1', 'candidates', 'c1'), locale);
    await click(page, T.propose);
    await go(page, P('seeker', 'nominations'), locale);
    await link(page, T.open);
    await page.waitForURL(/n1$/);
    await check(page, locale);
    await link(page, T.chooseSlot);
    await page.waitForURL(/interview$/);
    await check(page, locale);
    await page.getByRole('radio').first().check();
    await click(page, T.confirmSlot);
    await page.waitForURL(/n1$/);
    await go(page, P('employer', 'vacancies', 'v1', 'candidates', 'c1'), locale);
    await click(page, T.recordInterview);
    await click(page, T.issueOffer);
    await go(page, P('seeker', 'nominations', 'n1'), locale);
    await link(page, T.respond);
    await page.waitForURL(/offer$/);
    await check(page, locale);
    await click(page, T.accept);
    await page.waitForURL(/n1$/);
    await go(page, P('employer', 'vacancies', 'v1', 'candidates', 'c1'), locale);
    await click(page, T.confirmJoining);
    await expect(page.getByText(T.joined).first()).toBeVisible();
    await go(page, P('seeker', 'nominations', 'n1', 'joining'), locale);
    await click(page, T.confirmJoining);
    await check(page, locale);
    await go(page, P('employer'), locale);
  });
}

test('mobile: seeker bottom tabs and employer drawer · ar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/ar/prototype/seeker');
  await expect(
    page.getByRole('navigation', { name: 'التنقل الرئيسي' }).locator('visible=true'),
  ).toHaveCount(1);
  await check(page, 'ar');
  await page.goto('/ar/prototype/employer');
  await page.getByRole('button', { name: 'فتح قائمة التنقل' }).click();
  await expect(page.getByRole('dialog', { name: 'التنقل الرئيسي' })).toBeVisible();
  await check(page, 'ar');
});

test.afterAll(() => {
  // Printed for the R1 evidence log.
  console.log(`screens checked: ${new Set(visited).size}`);
});
