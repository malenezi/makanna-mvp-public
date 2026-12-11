# 22 · UX Validation Plan (simulated and automated)

Status: v0.2, 10 Dec 2026. **Revised by instruction of Prof. Mamdouh (10 Dec 2026):** the MVP must not depend on recruiting or involving real employers, reviewers, seekers or other external participants. The three validation rounds (weeks 4, 12 and 33) use AI-assisted reviews, simulated personas, synthetic data and automated testing. **Genuine user validation is a possible future enhancement, not a prerequisite for delivering the MVP** (§9).

The Phase 2 prototype remains a **design hypothesis**. Simulated validation reduces risk but does not prove that real users will succeed; this limitation is recorded as CF-12 in doc 01 and stated in every round's report.

> **Contractual status.** Real-user usability testing (CF-12), expert grading of the test dataset (CF-13) and human UAT (CF-14) remain contractual deliverables. They are **deferred as proposed scope deviations, not removed.** This plan delivers the substitutes. Implications and the formal acceptance each needs at Gate 1 are set out in doc 21 §11.

## 1. Methods

| Method | What it does | Tooling | Rounds |
|---|---|---|---|
| **AI-assisted UX review** | Structured heuristic review of each screen and flow against Nielsen's heuristics, the experience principles (doc 17 §2), the Arabic UI rules (doc 10 §8) and the trust patterns; findings with severity and evidence screenshot | Claude reviewer sessions with a fixed rubric and checklist; screenshots from Playwright | R1, R2, R3 |
| **Simulated personas** | Persona agents (doc 07: P1 seeker variants, P2/P2b/P2c employer, P3 reviewer, P4 admin) attempt goal-based tasks without step-by-step instructions, and think aloud in a log | Persona prompt cards (goal, context, knowledge level, language, device), browser automation in staging, transcript capture | R1 (prototype), R2, R3 |
| **Role-based scenarios** | Scripted scenarios per journey (doc 08) with expected outcomes, run across roles in sequence (employer creates → reviewer approves → seeker responds → employer confirms joining) | Playwright multi-actor scenarios | R2, R3 |
| **Synthetic realistic data** | Arabic, English and mixed CVs; vacancies across ≥ 5 job families; establishments of different sizes; edge-case profiles (sparse, overloaded, scanned, very long, injection attempts) | T-01-09 generator with seeded randomness; no real personal or employment data | All |
| **Automated E2E testing** | Every journey as an automated test, Arabic and English, mobile and desktop viewports | Playwright (T-07-20) | R2, R3 |
| **Accessibility and RTL validation** | Automated axe checks; keyboard-only navigation runs; screen-reader announcement checks with scripted assertions; RTL layout checks (no physical-direction CSS, mirrored icons, bidi isolation of numbers and IDs); visual regression in both directions | axe-core, Playwright keyboard runs, Storybook visual regression, lint rules (T-02-03) | All |
| **Scenario-based journey tests** | Complete journeys end-to-end including notifications, state changes and audit entries, checked against business rules BR-01…BR-08 | Playwright + API assertions + audit log queries | R2, R3 |
| **Adversarial testing** | Edge cases and workflow failures: consent withdrawn mid-pipeline, vacancy closed with active candidates, reviewer reassigned mid-review, expired OTP, duplicate submissions, concurrent edits, cost cap reached, AI service down, malformed and malicious CVs, cross-tenant access attempts, prompt injection in CVs and vacancies | Playwright, API fuzzing (Schemathesis), injection corpus (T-11-04), chaos toggles in staging | R2, R3 |

## 2. Hypotheses checked by simulation

| ID | Hypothesis | How simulation checks it | What simulation cannot prove |
|---|---|---|---|
| H-01 | The vacancy file gives one coherent view of a vacancy's lifecycle | Persona tasks "find who approved the list", "find why X was excluded", "export the decision record" succeed from the vacancy file without leaving it | Whether real HR staff adopt it |
| H-02 | Reasons and the approved-by line make the shortlist understandable | AI review scores each candidate card for explainability; persona must state the reason for each candidate from the screen alone | Real trust |
| H-03 | Fit categories suffice for employers (OD-16) | Persona comparisons; review of information sufficiency | Real preference |
| H-04 | Reviewers can review a list quickly with reasons | Action count and keystroke count per list; keyboard-only completion | Real review speed |
| H-05 | Masked identity is workable for reviewers (OD-19) | Persona reviewer completes decisions using evidence only | Real reviewer judgement |
| H-06 | Seekers understand the nomination model (no apply button) | Persona seekers explain "what happens next" from the screen; AI review of copy clarity | Real acceptance |
| H-07 | Layered consents are understandable | Persona states what was agreed to; readability check of consent copy (Arabic and English) | Real comprehension |
| H-08 | Showing the source sentence builds trust in extracted skills | Extraction accuracy on synthetic CVs; persona edits | Real trust |
| H-09 | Arabic copy is native; English is equally clear | AUI rule checks (automated grep + AI review), plural forms, bidi; parity of task success by language | Native-speaker perception at scale |
| H-10 | Admins can trace decisions | Persona admin audit tasks within time limits | — |

## 3. Rounds

| Round | When | Object | Methods | Exit criterion | Informs |
|---|---|---|---|---|---|
| **R1** | Weeks 3–4 (MS-1) | Coded clickable prototype from the Phase 2 canvas (T-02-11) | AI-assisted review of every screen; persona walkthroughs of the six core journeys in Arabic and English; a11y and RTL checks | No open severity-1 findings; each hypothesis rated (supported / weak / refuted) with evidence | Gate 1 design sign-off |
| **R2** | Week 12 (MS-4) | Working journeys in staging, synthetic data | AI review; persona runs; role-based scenarios; full E2E; adversarial set v1; a11y/RTL | E2E green; adversarial set has no severity-1 failure; a11y has no critical violations | Gate 2 recommendation |
| **R3** | Week 33 (MS-9) | MVP in the UAT environment, synthetic data | Everything in R2 plus full adversarial set, performance under load, English completeness, regression of all R1/R2 findings | Targets in §4 met | Production readiness and acceptance |

## 4. Measures and targets (R3)

| Measure | Target |
|---|---|
| Persona task success on core tasks | ≥ 95% across 3 runs per persona (AI runs vary; three runs reduce noise) |
| Scenario and E2E suite | 100% pass on main, Arabic and English, mobile and desktop |
| Adversarial suite | 0 severity-1 or severity-2 failures |
| Accessibility | 0 critical or serious axe violations; all journeys completable by keyboard only; WCAG 2.1 AA checklist complete |
| RTL | 0 physical-direction properties (lint); visual regression approved in both directions |
| Arabic copy rules | 0 violations of doc 10 §8 rules (automated + AI review) |
| Language parity | Persona success difference between Arabic and English ≤ 5 points |
| Business rules | BR-01…BR-08 negative tests all pass (for example, no path shows an unapproved candidate to an employer) |

## 5. Severity and handling

| Severity | Definition | Handling |
|---|---|---|
| 1 | Blocks a task, breaks a business rule, or could cause a wrong or unsafe decision | Fix before the gate the round informs |
| 2 | Major confusion or failure with a workaround | Fix in the next milestone; re-test |
| 3 | Minor friction | Backlog |
| 4 | Cosmetic | Backlog |

Each finding becomes a task in doc 13 with round, severity and evidence (screenshot, transcript excerpt or failing test).

## 6. Persona cards (summary)

| Card | Based on | Language | Device | Knowledge |
|---|---|---|---|---|
| Seeker A | P1, recent graduate | Arabic only | Low-end Android, slow network | First time on a skills platform |
| Seeker B | P1, 6 years' experience | Bilingual | iPhone | Used job boards; expects an "apply" button |
| HR officer | P2b | Arabic, English for technical terms | Laptop | Screens CVs manually today |
| Delegate | P2 | Arabic | Laptop and phone | Wants outcomes and records, little time |
| Platform specialist | P3 | Arabic | Desktop, keyboard user | Recruitment specialist, job-family knowledge |
| Establishment specialist | P3 under model A | Arabic | Laptop | Reviews only own establishment |
| Admin | P4 | Bilingual | Desktop | Operations and governance |
| Screen-reader user | Cross-role | Arabic | Desktop with screen reader | Accessibility check |

## 7. Evidence per milestone

Every round produces an evidence pack stored in the repository (`docs/evidence/ux/R{n}/`): rubric results, persona transcripts, E2E and adversarial reports, axe reports, visual regression approvals, findings register and the statement of limitations.

## 8. Data rule

Synthetic data only, throughout development and testing. The generator never uses real names, national IDs, phone numbers or employer records; phone numbers use reserved test ranges; CI fails if a scan detects patterns of real Saudi national IDs or real phone formats in fixtures.

## 9. Future enhancement: genuine user validation

Not scheduled and not a dependency. If the Client later chooses to run it (for example during the pilot), the method from v0.1 of this plan applies: moderated sessions with ≥ 5 representative users per primary journey, System Usability Scale, and the same hypotheses H-01…H-10. Results would be compared with the simulated findings to calibrate them.
