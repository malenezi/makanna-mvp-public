// OCR evaluation set (T-05-04, D-16): renders synthetic CVs as scanned, image-only PDFs.
// Input: a JSON file [{id, lang, cv}] (written by evaluate_ocr.py from eval-synth-v1, synthetic only).
// Output: <id>.pdf and <id>-noisy.pdf (rotated 0.8°, blurred, grey, lower contrast) in OUT_DIR.
// Usage: node infra/ocr/make-scanned-set.mjs IN.json OUT_DIR   (uses the pre-installed Playwright)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const [input, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const page = (lang, cv) => {
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const lines = cv
    .split('\n')
    .map((l) => `<p dir="auto">${esc(l) || '&nbsp;'}</p>`)
    .join('');
  return `<!doctype html><html lang="${lang === 'en' ? 'en' : 'ar'}" dir="${dir}"><head><meta charset="utf-8">
<style>body{font-family:'DejaVu Sans',sans-serif;font-size:14px;margin:40px;line-height:1.5}p{margin:0 0 6px}</style>
</head><body>${lines}</body></html>`;
};
const browser = await chromium.launch();
const ctx = await browser.newContext({
  deviceScaleFactor: 2,
  viewport: { width: 794, height: 1123 },
});
const p = await ctx.newPage();
for (const { id, lang, cv } of JSON.parse(readFileSync(input, 'utf8'))) {
  await p.setContent(page(lang, cv));
  const shot = (await p.screenshot({ fullPage: true })).toString('base64');
  for (const noisy of [false, true]) {
    const style = noisy
      ? 'width:100%;transform:rotate(0.8deg);filter:blur(0.6px) grayscale(1) contrast(0.8)'
      : 'width:100%';
    await p.setContent(
      `<!doctype html><html><body style="margin:0"><img src="data:image/png;base64,${shot}" style="${style}"></body></html>`,
    );
    writeFileSync(join(outDir, `${id}${noisy ? '-noisy' : ''}.pdf`), await p.pdf({ format: 'A4' }));
  }
}
await browser.close();
console.log('scanned set written');
