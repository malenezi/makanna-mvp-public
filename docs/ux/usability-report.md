# Validation round R1: usability report (simulated)

Status: v1.0, 10 Dec 2026. Task T-02-12. Method: doc 22 v0.2 (simulated and automated, no external participants).
Evidence: [`docs/evidence/ux/R1/`](../evidence/ux/R1/README.md).

> **Limitation (CF-12).** This round used AI-assisted review, simulated personas, synthetic data and automated checks. It reduces design risk but **does not show that real seekers, HR staff or reviewers will succeed**. Real-user usability testing (CF-12) stays a contractual deliverable, deferred as a proposed scope deviation that needs formal acceptance at Gate 1 (doc 21 §11). It has not been removed.

## 1. Summary

| Item | Result |
|---|---|
| Object tested | Coded clickable prototype (T-02-11), `/[locale]/prototype`, build of 10 Dec 2026 |
| Screens reviewed | 33 distinct screens × Arabic and English = 66 desktop captures, plus 2 mobile captures (390 × 780). All 68 viewed against the rubric |
| Journeys walked | Six core journeys (J-EM-1, J-EM-2, J-RV-1, J-SK-1, J-EM-3, J-SK-2) in Arabic and English, as one connected story |
| Automated checks | 50 unique screen states, 0 axe WCAG 2.1 AA violations; `dir` correct on every state; e2e 3/3 pass |
| Keyboard-only | Reviewer journey (4 decisions + publish) completed with keyboard alone |
| Findings | 11 in total: severity 1: **0**; severity 2: 3 (2 fixed, 1 planned for MS-4); severity 3: 5; severity 4: 3 (1 fixed) |
| Exit criterion (doc 22 §3) | **Met:** no open severity-1 finding; every hypothesis rated, or marked not testable in R1 with the reason |

## 2. Method

1. **Rubric review.** Every screen was captured full-page by the e2e run (`R1_SHOTS=<dir>`) and reviewed against a fixed rubric: Nielsen's ten heuristics, doc 17 §2 experience principles, the Arabic UI rules (doc 10 §8), and the trust patterns: reasons with evidence, approved-by line, disclaimer, version stamp, masked identity, and no automatic rejection. Rubric results are in [`rubric.md`](../evidence/ux/R1/rubric.md).
2. **Simulated personas.** The persona cards in doc 22 §6 were used to walk each journey toward a goal, with a think-aloud log ([`persona-walkthroughs.md`](../evidence/ux/R1/persona-walkthroughs.md)). The walkthroughs were done by one AI reviewer reading the rendered screens. They were not separate agent sessions and do not include repeated runs; R2 adds three runs per persona.
3. **Automated checks.** Playwright e2e with axe on every state, a direction check, and title checks. The Storybook visual regression and axe suite (46 tests) cover the components. Lint covers RTL and fixtures. See [`automated-checks.md`](../evidence/ux/R1/automated-checks.md).

## 3. Findings register

Severity follows doc 22 §5.

| ID | Sev | Screen | Finding | Status |
|---|---|---|---|---|
| F-01 | 2 | SH-05, SH-03 (invite, sign-in, OTP) | No brand header and no language switch. A seeker who opens an SMS link in the wrong language cannot switch, and the page does not say whose it is | **Fixed** in this round: brand header, skip link and language switch added; e2e asserts the switch link |
| F-02 | 3 | Prototype index | No language switch | **Fixed** (same change) |
| F-03 | 2 | EM-06 classification card | The skill lists are read-only. The spec says the HR officer can confirm, edit and set importance (required or preferred) | **Open, planned.** Belongs to the real screen T-07-10 (MS-4). Faking it in the prototype would contradict the static fit explanations. Re-test in R2 |
| F-04 | 3 | RV-03 reviewer workspace | Each candidate card is long, so a four-candidate list needs heavy scrolling (bears on H-04) | Backlog: compact card with expandable evidence; measure again in R2 |
| F-05 | 2 | RV-03 publish dialog | The reviewer could publish while candidates were still undecided, and the dialog did not say so | **Fixed:** the dialog now names how many candidates have no decision and says they will not reach the establishment. Whether publishing with undecided candidates is allowed at all is a business rule, so the real build keeps it configurable (open question in §6) |
| F-06 | 4 | SK-01 consents | The warning about matching consent shows before the seeker makes any choice | Backlog: show it only when matching is switched off |
| F-07 | 3 | Mobile (390 px) | The prototype banner fills about a third of the first screen, and the three-step tracker wraps to a second line | Backlog: the banner is prototype-only; the tracker gets a compact mobile variant in T-02-08 follow-up |
| F-08 | 3 | SK-07 nomination | «الانسحاب من الترشيح» is a filled danger button at the end of the page, more prominent than the main next step | Backlog: secondary danger style, with the confirmation dialog kept |
| F-09 | 4 | SH-03 sign-in | Heading «إرسال الرمز» repeats the button label. «تسجيل الدخول» is clearer as the page title | Backlog |
| F-10 | 3 | App 404 (not the prototype) | For a dynamic 404, the first HTML response is Next's error shell, and `lang` and `dir` arrive only after hydration. It renders correctly in a browser | Known Next.js streaming limitation; track and re-check on framework upgrade |
| F-11 | 4 | SH-03 OTP | The verify button read «تحقق» (imperative). Buttons take the masdar | **Fixed:** «التحقق» |

Each open finding is added to doc 13 as backlog against the screen's build task (§5 of doc 22).

## 4. Hypotheses

| ID | Rating | Evidence | What R1 could not show |
|---|---|---|---|
| H-01 vacancy file is one coherent view | **Weak** | The vacancy file holds overview, approved list and pipeline tabs with a stage track. «Find who approved the list» and «find why X was excluded» are possible. Export of the decision record is not prototyped | Export task; real HR adoption |
| H-02 reasons and approved-by make the shortlist understandable | **Supported** | Every candidate card shows typed reasons (required skill, experience, preferred skill, gap), a quoted evidence sentence, «اعتمدها المراجع», the disclaimer and a version stamp. The persona stated each candidate's reason from the screen alone | Real trust |
| H-03 fit categories suffice (OD-16) | **Weak** | Personas could compare four candidates by band and reasons. With only four synthetic candidates, the cases where bands tie are thin | Real preference; larger lists |
| H-04 reviewers review quickly with reasons | **Weak** | Keyboard-only completion succeeded: 4 decisions plus publish in 55 key presses, including re-tabbing from the page top after each decision. Pointer path: 3 actions per decision and 2 to publish. Long cards (F-04) slow the scan | Real speed; focus return after each decision dialog to be tuned |
| H-05 masked identity is workable (OD-19) | **Supported** | The reviewer saw initials, city, reasons and evidence only, and completed every decision without needing identity | Real reviewer judgement |
| H-06 seekers understand nomination (no apply button) | **Supported** | No apply button anywhere. Seeker home says «أكمل ملفك لتدخل المطابقة», and the empty state explains that nominations appear after the reviewer approves. The stage track shows what comes next | Real acceptance by Seeker B, who expects «تقديم» |
| H-07 layered consents are understandable | **Supported, with F-06** | Four separate switches, each with a one-line purpose. The persona could restate each one. Copy follows the arabic-ui rules | Real comprehension; formal readability score |
| H-08 source sentence builds trust | **Supported** | Each extracted skill shows its source sentence and a confidence badge; delete and add are available | Real trust; extraction accuracy (MS-3) |
| H-09 Arabic native, English equally clear | **Supported** | One rule violation found and fixed (F-11, an imperative on a button). Otherwise none (no «تم + مصدر», masdar buttons, imperative hints, correct duals and plurals, `<bdi>` on numbers and ids). English mirrors the layout and completes the same journey | Native-speaker perception at scale |
| H-10 admins can trace decisions | **Not tested in R1** | Admin screens are not part of the prototype scope (T-02-11 covers the six core journeys) | Planned for R2 on the working build |

## 5. Accessibility and RTL

- axe WCAG 2.1 AA: 0 violations across 50 unique states in Arabic and English, including dialogs and the mobile drawer.
- Two real defects were found by the automated run and fixed before this report: missing document titles, and a radio group that kept its old value between decisions. Both are recorded in the T-02-11 evidence.
- The skip link is the first Tab stop; Escape closes the drawer and dialogs; the language switch keeps the current page.
- RTL lint: 0 physical-direction properties. Visual baselines are approved in both directions (Storybook, 46 tests).

## 6. Questions for the Client (non-blocking)

1. **Publishing with undecided candidates (F-05).** May a reviewer publish a list while some candidates have no decision? The prototype allows it and warns. The real build keeps it as a configuration value until the Client decides. Added to the decision pack backlog; no behaviour is hard-coded.

## 7. Limitations

- Simulated personas only, with one run per persona; R2 uses three runs.
- Synthetic data: one vacancy, four candidates and one pool candidate.
- No admin journey, no notifications, and no real AI output (the prototype uses fixed explanations).
- Real-user validation (CF-12) remains deferred, not removed; see the box at the top.
