/**
 * Increment 2 journeys end to end (MS-2/MS-3): J-SK-1 steps 4–8 and J-SK-4 steps 1–2 for a seeker,
 * J-EM-1 steps 2–5 and J-EM-2 for an establishment delegate. Real Keycloak, the core API under row-level
 * security and this web app; Arabic first with English checks, axe on every screen. Synthetic data only.
 * Establishment activation is an administrator call to the API (no admin screen before MS-6).
 */
import { randomInt, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  adminAccessToken,
  adminApi,
  axe,
  invite,
  kcUserByUsername,
  phone,
  signInOnKeycloak,
  sql,
  startSink,
  stopSink,
} from './support';

test.skip(!!process.env.JOURNEY_IDLE, 'idle-timeout run');

let admin: string;
test.beforeAll(async () => {
  await startSink();
  admin = await adminAccessToken();
});
test.afterAll(() => stopSink());

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/journey/increment2/${name}.png`, fullPage: true });

/** A synthetic PDF: real magic bytes, no personal data. */
const SYNTHETIC_CV = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n% synthetic CV for journeys\ntrailer << /Root 1 0 R >>\n%%EOF\n',
);

async function acceptInvitation(page: Page, link: string, identifier: string, to: string) {
  await page.goto(link);
  await page.getByRole('link', { name: /متابعة لتسجيل الدخول|Continue to sign in/ }).click();
  await signInOnKeycloak(page, identifier, to);
  await page.getByRole('button', { name: /قبول الدعوة|Accept invitation/ }).click();
}

test('J-SK-1 and J-SK-4: a seeker decides each consent, builds a profile with a CV and confirmed skills, then withdraws matching (ar, en)', async ({
  page,
}) => {
  const mobile = phone(3);
  const link = await invite(admin, {
    role: 'seeker',
    channel: 'sms',
    contact: mobile.replace('+966', '0'),
  });
  await acceptInvitation(page, link, mobile.replace('+966', '0'), mobile);
  await expect(page).toHaveURL(/\/ar\/seeker\?welcome=1$/);
  const userId = (await kcUserByUsername(mobile))!.id;

  // SK-02: consents come first; nothing else is possible for matching before them.
  await expect(page.getByText('ابدأ بمراجعة موافقاتك')).toBeVisible();
  await expect(page.getByText('ملفك غير جاهز للمطابقة بعد')).toBeVisible();
  await axe(page);
  await shot(page, 'sk02-home-first-run-ar');

  // SK-01: each purpose with what it allows and what happens without it; one decision each.
  await page.getByRole('link', { name: 'مراجعة الموافقات' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الخصوصية والموافقات');
  await expect(page.getByText('ما يتيحه:').first()).toBeVisible();
  await expect(page.getByText('دون موافقتك:').first()).toBeVisible();
  await axe(page);
  await shot(page, 'sk01-consents-first-run-ar');
  for (const purpose of [
    'cv_processing',
    'matching',
    'share_with_employer',
    'notifications_email',
    'notifications_sms',
  ]) {
    const group = page.getByTestId(`first-run-${purpose}`);
    const agree = ['cv_processing', 'matching'].includes(purpose);
    await group.getByLabel(agree ? 'موافقة' : 'عدم موافقة', { exact: true }).check();
  }
  await page.getByRole('button', { name: 'حفظ اختياراتي' }).click();
  await expect(page.getByText('حُفظت اختياراتك.')).toBeVisible();
  await expect(page.getByTestId('consent-history').locator('tbody tr')).toHaveCount(5);
  expect(
    sql(
      `SELECT count(*) FROM core.consent_records WHERE user_id = '${userId}' AND action = 'granted'`,
    ),
  ).toBe('2');
  expect(
    sql(
      `SELECT count(*) FROM core.consent_records WHERE user_id = '${userId}' AND action = 'declined'`,
    ),
  ).toBe('3');
  await shot(page, 'sk12-privacy-after-decisions-ar');

  // SK-03: manual details; the name is stored encrypted, never in clear text.
  await page.goto('/ar/seeker/profile');
  await expect(
    page.getByText('لا نطلب الجنس ولا العمر ولا الجنسية ولا الحالة الاجتماعية'),
  ).toBeVisible();
  await page.getByLabel('الاسم الكامل').fill('سارة التجريبية');
  await page.getByLabel('مدينة الإقامة').fill('الرياض');
  await page.getByLabel('دوام كامل').check();
  await page.locator('#basics').getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('حُفظت التغييرات.')).toBeVisible();
  await expect(page.getByLabel('الاسم الكامل')).toHaveValue('سارة التجريبية');
  expect(
    sql(
      `SELECT position(convert_to('سارة', 'UTF8') in full_name_enc) FROM core.person_identity WHERE user_id = '${userId}'`,
    ),
  ).toBe('0');

  // SK-04: the CV goes to quarantine and waits for the scan (parsing arrives in increment 3).
  await page
    .getByLabel('ملف السيرة')
    .setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: SYNTHETIC_CV });
  await page.getByRole('button', { name: 'رفع السيرة' }).click();
  await expect(page.getByText('رُفعت السيرة، وهي بانتظار الفحص.')).toBeVisible();
  await expect(page.getByTestId('cv-current')).toContainText('بانتظار الفحص');
  expect(
    sql(`SELECT status FROM core.cv_documents WHERE user_id = '${userId}' AND status <> 'deleted'`),
  ).toBe('scan_pending');

  // SK-03 experience, then SK-05 skills from the reference data, confirmed.
  await page.getByLabel('المسمى الوظيفي').fill('محاسب');
  await page.getByLabel('تاريخ البدء').fill('2022-01');
  await page.getByLabel('أعمل فيها حاليًا').check();
  await page.getByRole('button', { name: 'إضافة الخبرة' }).click();
  await expect(page.getByText('أُضيفت الخبرة.')).toBeVisible();
  await page.getByLabel('البحث عن مهارة').fill('المحاسبة');
  await page.locator('#skills').getByRole('button', { name: 'بحث' }).click();
  await page.getByRole('button', { name: 'إضافة: المحاسبة العامة' }).click();
  await expect(page.getByTestId('seeker-skills')).toContainText('المحاسبة العامة');
  await expect(page.getByTestId('seeker-skills')).toContainText('أضفتها بنفسك');
  await page.getByRole('button', { name: 'تأكيد المهارات' }).click();
  await expect(page.getByText('أُكّدت مهاراتك.')).toBeVisible();
  await axe(page);
  await shot(page, 'sk03-05-profile-ar');
  await page.goto('/ar/seeker');
  await expect(page.getByText('ملفك جاهز للمطابقة')).toBeVisible();
  await shot(page, 'sk02-home-ready-ar');

  // J-SK-4: withdrawing matching explains the effect (24 h, open decision OD-27) and is dated.
  await page.goto('/ar/seeker/privacy');
  await page.locator('#p-matching').getByRole('link', { name: 'سحب الموافقة' }).click();
  await expect(page.getByText('يكتمل أثره خلال 24 ساعة على الأكثر')).toBeVisible();
  await expect(page.getByText('بقرار لم يُعتمد بعد')).toBeVisible();
  await axe(page);
  await shot(page, 'sk12-withdraw-confirm-ar');
  await page.getByRole('button', { name: 'تأكيد السحب' }).click();
  await expect(page.getByText('سُجّل سحب الموافقة.')).toBeVisible();
  await expect(page.locator('#p-matching')).toContainText('مسحوبة');
  await expect(page.locator('#p-matching')).toContainText('يكتمل أثر السحب قبل');
  expect(
    sql(
      `SELECT count(*) FROM audit.events WHERE action = 'consent.withdrawn' AND actor_id = '${userId}'`,
    ),
  ).toBe('1');
  await page.goto('/ar/seeker');
  await expect(page.getByText('ملفك غير جاهز للمطابقة بعد')).toBeVisible();
  await expect(page.getByTestId('profile-gaps')).toContainText('امنح موافقة المطابقة');

  // English, left to right, same data.
  await page.goto('/en/seeker/privacy');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy and consents');
  await expect(page.locator('#p-matching')).toContainText('Withdrawn');
  await axe(page);
  await shot(page, 'sk12-privacy-en');
  await page.goto('/en/seeker/profile');
  await expect(page.getByTestId('seeker-skills')).toContainText('General accounting');
  await axe(page);
  await shot(page, 'sk03-05-profile-en');
});

test('J-EM-1 and J-EM-2: a delegate registers the establishment, prepares a vacancy file, publishes after activation, edits, pauses and closes it (ar, en)', async ({
  page,
}) => {
  const est = await adminApi<{ id: string }>(admin, 'POST', '/establishments', {
    nameAr: 'منشأة الرحلة التركيبية',
    nameEn: 'Synthetic Journey Establishment',
  });
  const email = `delegate${phone(4).slice(-4)}@makanna.test`;
  const link = await invite(admin, {
    role: 'employer_delegate',
    channel: 'email',
    contact: email,
    establishmentId: est.id,
  });
  await acceptInvitation(page, link, email, email);
  await expect(page).toHaveURL(/\/ar\/employer\?welcome=1$/);
  await expect(page.getByText('أكمل بيانات المنشأة ثم أرسلها للتفعيل.')).toBeVisible();
  await axe(page);
  await shot(page, 'em03-dashboard-draft-ar');

  // EM-01 registration, then submission for activation (status pending).
  await page.getByRole('link', { name: 'عرض بيانات المنشأة' }).click();
  await page.getByLabel('رقم السجل التجاري').fill(String(randomInt(10 ** 9, 10 ** 10)));
  await page.getByLabel('النشاط الاقتصادي').selectOption('K');
  await page.getByLabel('حجم المنشأة').selectOption('small');
  await page.getByLabel('المدينة').fill('جدة');
  await page.getByLabel('اسم مسؤول التواصل').fill('مسؤول تجريبي');
  await page.getByLabel('بريد التواصل').fill(`contact${phone(4).slice(-4)}@makanna.test`);
  await page.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('حُفظت التغييرات.')).toBeVisible();
  await page.getByRole('button', { name: 'إرسال للتفعيل' }).click();
  await expect(page.getByText('أُرسل طلب التفعيل.')).toBeVisible();
  await expect(page.getByTestId('establishment-status-help')).toContainText(
    'لا يُتاح النشر قبل التفعيل',
  );
  await axe(page);
  await shot(page, 'em02-pending-ar');

  // EM-04 → EM-05: a draft vacancy can be prepared while the establishment waits.
  await page.goto('/ar/employer/vacancies');
  await page.getByLabel('المسمى الوظيفي').fill('محاسب أول');
  await page.getByRole('button', { name: 'إنشاء وظيفة' }).click();
  await expect(page.getByText('أُنشئت الوظيفة مسودةً.')).toBeVisible();
  const vacancyId = page.url().match(/vacancies\/([0-9a-f-]{36})/)![1]!;
  await expect(page.getByTestId('readiness-gaps')).toContainText('المنشأة غير مفعّلة بعد');

  await page
    .getByLabel('الوصف')
    .fill(
      'نبحث عن محاسب أول يتولى إعداد القوائم المالية الشهرية، ومتابعة التسويات البنكية، والالتزام بمتطلبات ضريبة القيمة المضافة، والتنسيق مع فريق المراجعة.',
    );
  await page.locator('#details').getByLabel('المدينة').fill('جدة');
  await page.getByLabel('نوع العقد').selectOption('full_time');
  await page.getByLabel('أدنى سنوات الخبرة').fill('3');
  await page.locator('#details').getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('حُفظت التغييرات.')).toBeVisible();

  // EM-06 classification card and skills, chosen from the reference data.
  await page.getByLabel('البحث عن مهنة').fill('محاسب');
  await page.locator('#classification').getByRole('button', { name: 'بحث' }).click();
  await page.getByRole('button', { name: 'اختيار: محاسب', exact: true }).click();
  await expect(page.getByTestId('occupation')).toContainText('محاسب');
  await expect(page.locator('#classification')).toContainText('متوسط الخبرة');
  await page.getByLabel('البحث عن مهارة').fill('القوائم');
  await page.locator('#skills').getByRole('button', { name: 'بحث' }).click();
  await page.getByRole('button', { name: 'إضافة مطلوبة: إعداد القوائم المالية' }).click();
  await expect(page.getByTestId('vacancy-skills')).toContainText('إعداد القوائم المالية');
  await page.getByRole('button', { name: 'تأكيد التصنيف والمهارات' }).click();
  await expect(page.getByText('أُكّد التصنيف والمهارات.')).toBeVisible();

  // BR-06: publishing is refused while the establishment is not active, and the page says why.
  await expect(page.getByRole('button', { name: 'نشر الوظيفة' })).toBeDisabled();
  await expect(page.getByTestId('readiness-gaps')).toContainText('المنشأة غير مفعّلة بعد');
  await axe(page);
  await shot(page, 'em05-07-file-blocked-ar');

  // The administrator activates the establishment (API until MS-6); publishing opens.
  await adminApi(admin, 'POST', `/establishments/${est.id}/activate`);
  await page.reload();
  await page.getByRole('button', { name: 'نشر الوظيفة' }).click();
  await expect(page.getByText('نُشرت الوظيفة، وأصبحت جاهزة للمطابقة.')).toBeVisible();
  await expect(page.locator('#readiness')).toContainText('جاهزة للمطابقة');
  expect(
    sql(
      `SELECT count(*) FROM outbox.messages WHERE topic = 'vacancy.ready_for_matching' AND payload->>'vacancyId' = '${vacancyId}'`,
    ),
  ).toBe('1');
  await axe(page);
  await shot(page, 'em07-published-ar');

  // C3.5: changing the description withdraws the confirmation until the employer confirms again.
  await page
    .getByLabel('الوصف')
    .fill(
      'نبحث عن محاسب أول يتولى إعداد القوائم المالية الشهرية ومتابعة التسويات البنكية والالتزام بمتطلبات ضريبة القيمة المضافة وإعداد تقارير الإدارة الدورية.',
    );
  await page.locator('#details').getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByTestId('confirmation')).toHaveText('لم يُؤكَّد التصنيف والمهارات بعد.');
  await expect(page.getByTestId('readiness-gaps')).toContainText('أكّد التصنيف والمهارات');
  await page.getByRole('button', { name: 'تأكيد التصنيف والمهارات' }).click();
  await expect(page.locator('#readiness')).toContainText('جاهزة للمطابقة');

  // Pause, then close with a reason; the history records each step with the role.
  await page.getByRole('button', { name: 'إيقاف مؤقت' }).click();
  await expect(page.getByText('أُوقفت الوظيفة مؤقتًا، وتوقفت المطابقة عليها.')).toBeVisible();
  await page.getByText('إغلاق الوظيفة', { exact: true }).first().click();
  await page.getByLabel('سبب الإغلاق').fill('اكتمل الاحتياج من مصادر أخرى');
  await page.locator('#confirm form').last().getByRole('button', { name: 'إغلاق الوظيفة' }).click();
  await expect(page.getByText('أُغلقت الوظيفة.')).toBeVisible();
  await expect(page.locator('#history li')).toHaveCount(4); // draft, published, paused, closed
  await expect(page.locator('#history')).toContainText('مفوض المنشأة');
  await shot(page, 'em07-closed-ar');
  expect(
    sql(
      `SELECT string_agg(action, ',' ORDER BY chain_seq) FROM audit.events WHERE entity_id = '${vacancyId}' AND action IN ('vacancy.published', 'vacancy.paused', 'vacancy.closed')`,
    ),
  ).toBe('vacancy.published,vacancy.paused,vacancy.closed');

  // English vacancy file, left to right.
  await page.goto(`/en/employer/vacancies/${vacancyId}`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { name: 'Vacancy readiness' })).toBeVisible();
  await expect(page.locator('#history')).toContainText('Establishment delegate');
  await axe(page);
  await shot(page, 'em07-file-en');

  // A vacancy that is not this establishment's does not exist for this user (404, not 403).
  const missing = await page.goto(`/ar/employer/vacancies/${randomUUID()}`);
  expect(missing?.status()).toBe(404);
});
