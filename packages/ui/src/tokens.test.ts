// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { color } from './tokens.js';
import { contrastRatio } from './contrast.js';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8').toLowerCase();
const kebab = (k: string): string =>
  k
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([a-z])(\d)/g, '$1-$2')
    .toLowerCase();

describe('Direction A tokens', () => {
  it.each(Object.entries(color))('CSS variable matches tokens.ts: %s', (k, v) => {
    const name = `--mk-${kebab(k)}`;
    expect(css).toContain(`${name}: ${v.toLowerCase()};`);
  });
  it.each([
    ['text', 'surface'],
    ['text', 'canvas'],
    ['muted', 'surface'],
    ['subtle', 'surface'],
    ['azure700', 'surface'],
    ['navy', 'surface'],
    ['teal700', 'surface'],
    ['success', 'successBg'],
    ['warning', 'warningBg'],
    ['danger', 'dangerBg'],
    ['info', 'infoBg'],
  ] as const)('%s on %s meets WCAG 2.1 AA (4.5:1)', (fg, bg) => {
    expect(contrastRatio(color[fg], color[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it('white on the action colour meets AA', () => {
    expect(contrastRatio('#FFFFFF', color.azure700)).toBeGreaterThanOrEqual(4.5);
  });
});
