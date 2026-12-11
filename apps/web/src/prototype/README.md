# Clickable prototype · نموذج واجهات تفاعلي (T-02-11)

Route: `/[locale]/prototype`. Review aid for validation round R1 (doc 22) and the Gate 1 evidence pack. Not part of the product: it is labelled on every screen, set to `noindex`, uses synthetic data only (`data.ts`) and keeps its state in `sessionStorage`.

Covers every step of J-SK-1, J-SK-2, J-EM-1, J-EM-2, J-EM-3 and J-RV-1 (doc 08) with the coded component library. The three roles share one state, so a reviewer's approval appears for the establishment and the seeker.

Tests: `pnpm --filter @makanna/web test:e2e` walks all journeys in Arabic and English with axe (WCAG 2.1 AA) and a direction check on every screen (`apps/web/e2e/prototype.spec.ts`).

When a real screen is built (MS-3 onward), it replaces the prototype screen; the prototype is removed before go-live.
