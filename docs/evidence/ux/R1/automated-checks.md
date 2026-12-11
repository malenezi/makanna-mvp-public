# R1 automated checks

Run locally on 10 Dec 2026 against `next start` of the prototype build; the same suite runs in CI (`web-e2e` job).

## Playwright e2e (`apps/web/e2e/prototype.spec.ts`)

```
✓ connected journeys · ar (31.2s)
✓ connected journeys · en (30.3s)
screens checked: 50
✓ mobile: seeker bottom tabs and employer drawer · ar (2.0s)
3 passed (1.1m)
```

Per state: axe (WCAG 2.1 A/AA tags) = 0 violations; `<html dir>` matches the locale; non-empty localized `<title>`.
New in R1: assertion that sign-in screens carry a language switch (F-01), and that the publish dialog names undecided candidates (F-05).

## Keyboard-only reviewer run (H-04)

Script: Tab, Enter, Space only, from the reviewer workspace with the vacancy published.

```
candidate 1 اعتماد  dialog opened  keys so far 15
candidate 2 اعتماد  dialog opened  keys so far 25
candidate 3 اعتماد  dialog opened  keys so far 36
candidate 4 استبعاد dialog opened  keys so far 43
published alert: true  total keys 55
```

The count includes tabbing again from the top of the page after each decision; better focus return after the decision dialog would cut it (R2 measure).

## Component level (`packages/ui`)

- vitest + vitest-axe: 64 tests pass.
- Storybook Playwright visual + axe: 46 pass (23 stories × ar/en).

## Static

- `lint:root`: Prettier, RTL lint (no physical-direction CSS) and synthetic-fixture scan pass.
- `deps:check`: no boundary violations.
