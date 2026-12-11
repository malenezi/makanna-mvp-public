import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const index = JSON.parse(
  readFileSync(new URL('../storybook-static/index.json', import.meta.url), 'utf8'),
) as {
  entries: Record<string, { id: string; type: string }>;
};
const stories = Object.values(index.entries).filter((e) => e.type === 'story');

for (const story of stories) {
  for (const locale of ['ar', 'en'] as const) {
    test(`${story.id} · ${locale}`, async ({ page }) => {
      // Stories named "mobile" render at a phone viewport so mobile-only layout is covered.
      if (story.id.includes('mobile')) await page.setViewportSize({ width: 390, height: 780 });
      await page.goto(`/iframe.html?id=${story.id}&globals=locale:${locale}&viewMode=story`);
      await page.waitForSelector('#storybook-root > *');
      await page.evaluate(() => document.fonts.ready);
      expect(await page.locator('html').getAttribute('dir')).toBe(locale === 'ar' ? 'rtl' : 'ltr');
      const axe = await new AxeBuilder({ page })
        .include('#storybook-root')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        axe.violations.map(
          (v) =>
            `${v.id}: ${v.nodes.map((n) => n.failureSummary?.split('\n').slice(-1)[0] + ' @ ' + n.target.join(' ')).join(' | ')}`,
        ),
      ).toEqual([]);
      // Modal and full-page shell stories: capture the viewport (top layer and fixed bars sit outside the root).
      const target = /dialog|drawer|-shell-/.test(story.id)
        ? page
        : page.locator('#storybook-root');
      await expect(target).toHaveScreenshot(`${story.id}-${locale}.png`);
    });
  }
}

/*
 * Hover, focus and active states (T-02-04), captured with a real pointer and keyboard on the
 * InteractionTargets story. Focus uses the keyboard so :focus-visible applies as it does for users.
 */
const TARGETS = [
  'btn-primary',
  'btn-secondary',
  'btn-ghost',
  'btn-danger',
  'link',
  'textfield',
  'otp',
  'combobox',
  'checkbox',
  'radio',
  'switch',
] as const;
const PRESSABLE = new Set(['btn-primary', 'btn-secondary', 'btn-ghost', 'btn-danger', 'link']);

for (const locale of ['ar', 'en'] as const) {
  for (const name of TARGETS) {
    test(`interaction · ${name} · ${locale}`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=primitives--interaction-targets&globals=locale:${locale}&viewMode=story`,
      );
      await page.waitForSelector('#storybook-root > *');
      await page.evaluate(() => document.fonts.ready);
      const box = page.locator(`[data-state-target="${name}"]`);
      const control = box.locator('button, input, a').first();
      // Each state must render differently from rest in this browser; the baselines below then
      // guard what that state looks like.
      const shot = (): Promise<Buffer> => box.screenshot({ animations: 'disabled' });
      const rest = await shot();
      const differsFromRest = async (state: string): Promise<void> => {
        expect(rest.equals(await shot()), `${name} ${state} looks the same as rest`).toBe(false);
      };

      await control.hover();
      await differsFromRest('hover');
      await expect(box).toHaveScreenshot(`interaction-${name}-hover-${locale}.png`);

      await page.mouse.move(0, 0);
      await page.keyboard.press('Tab'); // keyboard modality, so focus() shows :focus-visible
      await control.focus();
      await expect(control).toBeFocused();
      await differsFromRest('focus');
      await expect(box).toHaveScreenshot(`interaction-${name}-focus-${locale}.png`);

      if (PRESSABLE.has(name)) {
        await control.hover();
        await page.mouse.down();
        await differsFromRest('active');
        await expect(box).toHaveScreenshot(`interaction-${name}-active-${locale}.png`);
        await page.mouse.up();
      }
    });
  }
}
