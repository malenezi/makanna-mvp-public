import { expect, test } from '@playwright/test';

/** T-11-01: browser security headers on public and experience pages, and the pages still work under them. */
test('pages carry the security headers and render under the CSP', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  for (const path of ['/ar', '/en/prototype/employer', '/ar/session-expired']) {
    const res = await page.goto(path);
    const h = res!.headers();
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['content-security-policy']).toContain("object-src 'none'");
    expect(h['content-security-policy']).toContain("form-action 'self'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('same-origin');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['strict-transport-security']).toContain('max-age=');
    expect(h['x-powered-by']).toBeUndefined();
  }
  // Hydrated client behaviour still works (the prototype is interactive).
  await page.goto('/ar/prototype/seeker');
  await expect(page.locator('main')).toBeVisible();
  expect(errors).toEqual([]);
});
