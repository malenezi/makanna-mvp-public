/**
 * Increment 3 (A-13 ranked-list part, D-25): a platform administrator signs in with code and TOTP, lands
 * on the read-only ranked lists, opens one vacancy's list and sees ranks, components, grounded reasons,
 * eligibility flags, versions and the recommendation notice, in Arabic and English; the read is audited.
 *
 * The scored run is written to the database as synthetic results in the shape the matcher stores (the
 * scoring itself is covered by the core integration tests and the AI harness); the seekers are real
 * matching-pool members (standing consent, confirmed skills), so the core API's BR-05 check applies.
 */
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  ADMIN,
  adminAccessToken,
  axe,
  signInOnKeycloak,
  sql,
  startSink,
  stopSink,
  totp,
} from './support';

test.skip(!!process.env.JOURNEY_IDLE, 'idle-timeout run');

const EST = randomUUID();
const VACANCY = randomUUID();
const RUN = randomUUID();
const SEEKERS = [randomUUID(), randomUUID(), randomUUID()];
const TITLE = `محاسب عام ${RUN.slice(0, 4)}`;

const reason = (code: string, ar: string, en: string) => ({
  code,
  params: {},
  text: { ar, en },
  phrasing: 'template',
});

test.beforeAll(async () => {
  await startSink();
  await adminAccessToken(); // creates the synthetic administrator with TOTP
  sql(`INSERT INTO core.establishments (id, name_ar, name_en, status, synthetic)
       VALUES ('${EST}', 'منشأة تجريبية للمطابقة', 'Synthetic matching establishment', 'active', true)`);
  sql(`INSERT INTO core.vacancies (id, establishment_id, created_by, title)
       VALUES ('${VACANCY}', '${EST}', '${randomUUID()}', '${TITLE}')`);
  for (const id of SEEKERS) {
    sql(
      `INSERT INTO core.candidate_profiles (user_id, skills_confirmed_at) VALUES ('${id}', now())`,
    );
    sql(`INSERT INTO core.consent_records (user_id, purpose_code, version, action)
         SELECT '${id}', 'matching', max(version), 'granted' FROM core.consent_purpose_versions
         WHERE purpose_code = 'matching'`);
  }
  sql(`INSERT INTO core.match_runs (id, vacancy_id, establishment_id, vacancy_version, job_id, status,
         scoring_config_version, embedding_model, embedding_model_version, scorer_version,
         explanation_version, pool_size, recalled, scored, completed_at)
       VALUES ('${RUN}', '${VACANCY}', '${EST}', 1, '${randomUUID()}', 'scored', 'scoring-v0-provisional',
         'BAAI/bge-m3', '5617a9f61b028005a4858fdac845db406aefb181', 'composite-v1', 'reasons-v1',
         120, 3, 3, now())`);
  const rows = [
    [0.82, false, { location: true, experience: true, qualification: true }],
    [0.64, false, { location: false, experience: true, qualification: true }],
    [0.37, true, { location: true, experience: false, qualification: true }],
  ] as const;
  rows.forEach(([composite, below, filters], i) => {
    const reasons = [
      reason(
        'REQUIRED_MATCHED',
        'يملك مهارتين من 3 مهارات أساسية.',
        'Holds 2 of 3 required skills.',
      ),
      i === 2
        ? reason(
            'EXPERIENCE_BELOW',
            'خبرته دون المطلوب.',
            'Experience is below what the vacancy asks.',
          )
        : reason(
            'EXPERIENCE_MET',
            'خبرته تفي بالمطلوب.',
            'Experience meets what the vacancy asks.',
          ),
      reason(
        'SIMILARITY',
        'ملفه قريب من وصف الوظيفة.',
        'The profile is close to the vacancy description.',
      ),
    ];
    const components = {
      requiredCoverage: 0.67,
      preferredCoverage: 0.5,
      semanticSimilarity: 0.8 - i * 0.1,
      experienceRelevance: i === 2 ? 0.2 : 0.9,
      qualificationsLanguages: 0.7,
    };
    sql(`INSERT INTO core.match_results (run_id, establishment_id, user_id, candidate_ref, similarity,
           filters, status, rank_system, composite, components, evidence, below_threshold, reasons)
         VALUES ('${RUN}', '${EST}', '${SEEKERS[i]}', 'c-${RUN.slice(0, 6)}-${i + 1}', 0.8, '${JSON.stringify(filters)}',
           'scored', ${i + 1}, ${composite}, '${JSON.stringify(components)}', '{}', ${below},
           '${JSON.stringify(reasons)}')`);
  });
});
test.afterAll(() => stopSink());

test('an administrator reads a vacancy ranked list, audited, without candidate identities (ar, en)', async ({
  page,
}) => {
  await page.goto('/api/auth/sign-in?locale=ar');
  await signInOnKeycloak(page, ADMIN.username);
  await page.waitForTimeout(30_000 - (Date.now() % 30_000) + 500);
  await page.locator('#otp').fill(totp(ADMIN.secret));
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL(/\/ar\/admin$/);
  await expect(
    page.getByRole('heading', { name: 'القوائم المرتبة بانتظار المراجعة' }),
  ).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: TITLE }).click();
  await expect(page).toHaveURL(new RegExp(`/ar/admin/match-runs/${RUN}$`));
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(
    page.getByText(
      'هذه توصية آلية مساندة، ولا تمثل قبولًا أو قرار توظيف. يخضع الترشيح للإجراءات البشرية المعتمدة.',
    ),
  ).toBeVisible();
  const items = page.getByTestId('ranked-item');
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText('يملك مهارتين من 3 مهارات أساسية.');
  await expect(items.nth(1)).toContainText('يحتاج نظر المراجع');
  await expect(items.nth(2)).toContainText('دون العتبة المؤقتة، ويبقى في القائمة ليقرر المراجع.');
  await expect(page.getByText('إعدادات مؤقتة')).toBeVisible();
  await axe(page);
  await page.screenshot({
    path: 'test-results/journey/increment3/ranked-list-ar.png',
    fullPage: true,
  });
  for (const id of SEEKERS) await expect(page.locator('body')).not.toContainText(id);

  await page.goto(`/en/admin/match-runs/${RUN}`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { name: `Ranked list: ${TITLE}` })).toBeVisible();
  await expect(page.getByTestId('ranked-item').first()).toContainText(
    'Holds 2 of 3 required skills.',
  );
  await axe(page);
  await page.screenshot({
    path: 'test-results/journey/increment3/ranked-list-en.png',
    fullPage: true,
  });

  expect(
    Number(
      sql(`SELECT count(*) FROM audit.events WHERE action = 'match_run.viewed'
           AND entity_id = '${VACANCY}' AND actor_role = 'platform_admin'`),
    ),
  ).toBeGreaterThanOrEqual(2);
  // Administrators still cannot enter the user experiences.
  expect((await page.goto('/ar/review'))?.status()).toBe(403);
  expect((await page.goto('/ar/employer'))?.status()).toBe(403);
});
