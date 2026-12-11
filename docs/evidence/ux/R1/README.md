# R1 evidence pack (T-02-12)

Report: [`docs/ux/usability-report.md`](../../../ux/usability-report.md).

| File | Contents |
|---|---|
| [`rubric.md`](rubric.md) | Rubric and per-screen results |
| [`persona-walkthroughs.md`](persona-walkthroughs.md) | Think-aloud logs for the six core journeys, Arabic and English |
| [`automated-checks.md`](automated-checks.md) | e2e, axe, keyboard-only, Storybook and lint results |
| `screens/sheet00.webp`…`sheet08.webp` | Contact sheets of the Arabic captures, in journey order, taken **before** the F-01/F-05 fixes (sheet08 = employer dashboard + mobile seeker home and employer drawer) |
| `screens/fix-F01-sign-in.webp` | Sign-in screen after the F-01 fix |

Reproduce the captures: build `apps/web`, then `R1_SHOTS=/tmp/r1 pnpm --filter @makanna/web test:e2e`.
All data is synthetic. CF-12 (real-user testing) remains deferred, not removed.
