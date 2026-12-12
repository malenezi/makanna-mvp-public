// Generates the synthetic PDF fixtures for T-05-04 ingestion tests with the pre-installed Chromium.
// Synthetic data only: reserved +966 50000 phone range, .test emails, invented names. Run from
// apps/ai-service: `node scripts/make-ingestion-fixtures.mjs`. The PDFs are committed so the Python
// tests need no browser; rerun this script to regenerate them.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright is pre-installed globally (CommonJS); the repository does not depend on it here.
const { chromium } = createRequire(import.meta.url)('playwright');

const out = new URL('../fixtures/ingestion/', import.meta.url);
const page = (dir, lang, body) => `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<style>body{font-family:'DejaVu Sans',sans-serif;font-size:14px;margin:40px;line-height:1.6}h1{font-size:20px}</style>
</head><body>${body}</body></html>`;

const docs = {
  'cv-ar.pdf': page('rtl', 'ar', `<h1>السيرة الذاتية</h1>
<p>الاسم: سارة المثال</p><p>الجوال: 0500001234</p><p>البريد: sara.m@makanna.test</p>
<h2>الخبرات</h2><p>محاسبة في شركة المثال للتجارة من 2019 إلى 2023، إعداد القوائم المالية والتسويات البنكية.</p>
<h2>المهارات</h2><p>المحاسبة، تحليل البيانات، خدمة العملاء</p>`),
  'cv-en.pdf': page('ltr', 'en', `<h1>Curriculum Vitae</h1>
<p>Name: Sarah Example</p><p>Mobile: +966 50 000 1122</p><p>Email: sarah.example@makanna.test</p>
<h2>Experience</h2><p>Accountant at Example Trading, 2018 - 2022. Prepared financial statements and reconciliations.</p>
<h2>Skills</h2><p>Accounting, data analysis, SQL, customer service</p>`),
  'cv-mixed.pdf': page('rtl', 'ar', `<h1>السيرة الذاتية / CV</h1>
<p>الاسم: لمى المثال — Lama Example</p><p>المهارات: Excel، SAP، خدمة العملاء</p>
<p>Skills: Python, SQL, project management</p>`),
};

const browser = await chromium.launch();
const ctx = await browser.newContext();
const p = await ctx.newPage();
for (const [name, html] of Object.entries(docs)) {
  await p.setContent(html);
  writeFileSync(new URL(name, out), await p.pdf({ format: 'A4', printBackground: true }));
}
// A "scanned" CV: the page is a picture of text, with no text layer.
await p.setContent(page('ltr', 'en', '<h1>Scanned CV</h1><p>Name: Scanned Example</p><p>Skills: accounting</p>'));
const png = (await p.screenshot({ fullPage: true })).toString('base64');
await p.setContent(`<!doctype html><html><body style="margin:0"><img src="data:image/png;base64,${png}" style="width:100%"></body></html>`);
writeFileSync(new URL('cv-scanned.pdf', out), await p.pdf({ format: 'A4' }));
// T-05-04 OCR (D-16): scanned CVs in Arabic, English and both, rendered as pictures at about 200 dpi
// (device scale 2). The "-noisy" variant is slightly rotated, blurred and grey, like a phone scan.
const scans = {
  'cv-scanned-ar.pdf': page('rtl', 'ar', `<h1>السيرة الذاتية</h1>
<p>الاسم: هدى المثال</p><p>الجوال: 0500004321</p><p>البريد: huda.m@makanna.test</p>
<h2>الخبرات</h2><p>محاسبة في شركة المثال للتجارة، إعداد القوائم المالية والتسويات البنكية.</p>
<h2>المهارات</h2><p>المحاسبة، تحليل البيانات، خدمة العملاء، إدارة المشاريع</p>`),
  'cv-scanned-en.pdf': page('ltr', 'en', `<h1>Curriculum Vitae</h1>
<p>Name: Omar Sample</p><p>Mobile: +966 50 000 7788</p><p>Email: omar.sample@makanna.test</p>
<h2>Experience</h2><p>Data analyst at Example Logistics. Built reports and dashboards.</p>
<h2>Skills</h2><p>Data analysis, SQL, Python, project management, customer service</p>`),
  'cv-scanned-mixed.pdf': page('rtl', 'ar', `<h1>السيرة الذاتية / CV</h1>
<p>الاسم: ريم المثال</p><p>الجوال: 0500006655</p>
<p>المهارات: المحاسبة، خدمة العملاء</p><p dir="ltr">Skills: Excel, SQL, accounting</p>`),
};
const ctx2 = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 794, height: 1123 } });
const p2 = await ctx2.newPage();
for (const [name, html] of Object.entries(scans)) {
  for (const noisy of [false, true]) {
    await p2.setContent(html);
    const shot = (await p2.screenshot({ fullPage: true })).toString('base64');
    const style = noisy
      ? 'width:100%;transform:rotate(0.8deg);filter:blur(0.6px) grayscale(1) contrast(0.8)'
      : 'width:100%';
    await p2.setContent(`<!doctype html><html><body style="margin:0"><img src="data:image/png;base64,${shot}" style="${style}"></body></html>`);
    const file = noisy ? name.replace('.pdf', '-noisy.pdf') : name;
    writeFileSync(new URL(file, out), await p2.pdf({ format: 'A4' }));
  }
}
await browser.close();
console.log('fixtures written');
