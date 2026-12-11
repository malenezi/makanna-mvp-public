# Gate 1 decision register

Prepared 10 Dec 2026. **Gate 1 is pending.** It stays pending until the Client's formal decisions and sign-off are recorded in `docs/governance/DECISION_LOG.md`. Nothing in this register is approved; each row is a recommendation for the Client, with Prof. Mamdouh's review first.

"Before implementation" means the build cannot proceed past the named point without the decision. "Configurable" means the platform is built with the options as settings, no option is switched on for real users, and the admin console shows "not decided" until the decision is recorded (doc 21 §4).

## Summary

| ID | Question | Recommendation | Timing |
|---|---|---|---|
| OD-05 | Model hosting option and cost cap | Option A (self-hosted open models) behind the gateway; Option B stays possible; cap set as configuration with no default | Before the AI service goes beyond synthetic data (MS-3); configurable meanwhile |
| OD-06 | Taxonomy | Saudi occupation codes + ESCO v1.2 skills via ISCO-08, plus a curated local extension | Before the real taxonomy import (MS-2, T-04-03) |
| OD-07 | Per-family quality floor and fairness groups | Floors slightly below the global targets; groups by CV language, city and experience band | Configurable; frozen before Gate 2 |
| OD-13 | Reference dataset size | 50 vacancies × 200 profiles across ≥ 5 families, synthetic, which satisfies both the RFP and the technical reference | Before dataset generation (MS-3) |
| ADRs | ADR-001…ADR-021 | Accept 20 as written; amend ADR-019 to match the built design system | At Gate 1 |
| CF-12 | Real-user usability testing | Accept the simulated substitute; reinstate as a dated pilot activity | At Gate 1 (contractual) |
| CF-13 | Expert-graded dataset | Accept the synthetic substitute for Gate 2; expert spot-check before go-live | At Gate 1 (contractual) |
| CF-14 | Human UAT | Accept the automated suite for Gate 3 readiness; short human UAT in the pilot | At Gate 1 (contractual) |
| OD-27 | Open nominations after consent withdrawal | Stop matching at once; close unshared nominations; pause shared ones until the seeker chooses | Configurable; before real personal data (pilot) |
| OD-28 | Publishing with undecided candidates | Allow publishing; undecided candidates stay in the reviewer's queue and are never shared | Configurable; before the reviewer workspace is built (MS-4) |

## OD-05 · Model hosting option and cost cap

- **Why it matters:** decides where models run, what Gate 2 measures, and the cost per match. RFP §4.9 requires in-Kingdom processing.
- **Recommendation:** Option A, self-hosted open models, behind the model gateway (ADR-011). The preliminary benchmark (`docs/ai/model-benchmark-report.md`) shows that small open embedding models beat the lexical baseline by a wide margin on Arabic and cross-language matching, and run on CPU. Qwen3-Embedding-0.6B (Apache-2.0) is the leading embedding candidate, with BGE-M3 (MIT) as fallback. Small extraction LLMs (Qwen2.5-1.5B, Qwen3-1.7B) reached Arabic F1 0.45–0.63 and failed some injection checks, so the extraction model is chosen after 7B-class Arabic models are measured on suitable hardware (option c or d).
- **Cost cap:** set a monthly cap and a per-match cap as configuration with **no default**; the Client enters values once the provider's in-Kingdom prices are known at contracting. Until then staging runs with a token limit per day.
- **Alternatives:** Option B (managed in-Kingdom endpoint): less operations work, but no provider is selected, so there is nothing to measure yet; the gateway keeps it open. Delaying the decision: the AI service is built and evaluated on synthetic data, but Gate 1 cannot close.
- **Timing:** configurable now; required before real data reaches the AI service.

## OD-06 · Taxonomy

- **Why it matters:** every vacancy, skill and match uses it; changing it later forces re-matching.
- **Recommendation:** two layers joined through ISCO-08: the Saudi occupation classification for vacancies and job families, ESCO v1.2 skills (Arabic labels exist) for skills, and a small curated local extension with source and date (`docs/product/taxonomy-assessment.md`).
- **Alternatives:** a single source (Saudi codes only: no linked skills layer, so skills must be built by hand; ESCO only: occupations do not match how Saudi establishments describe jobs). A custom taxonomy: highest effort and no external reference.
- **Timing:** before the real import (T-04-03). Development uses a sample.

## OD-07 · Per-family quality floor and fairness groups

- **Why it matters:** a global average can hide one job family that performs badly; the exposure-gap metric (AI-17) needs defined groups.
- **Recommendation:** per-family floors of extraction F1 ≥ 0.70 and P@5 ≥ 0.60, against global targets of 0.75 and 0.70. Fairness groups for synthetic evaluation: CV language (Arabic, English, mixed), city, and years-of-experience band. Protected attributes are never features; measuring by gender or nationality needs the DPIA and real data, so it is not part of Gate 2.
- **Alternatives:** no floor (simpler, but a weak family can pass unnoticed); floors equal to the global targets (strict; synthetic noise may fail small families).
- **Timing:** configurable; frozen before the Gate 2 evaluation.

## OD-13 · Reference dataset size

- **Why it matters:** Gate 2 metrics are measured on it; too small a set gives unstable numbers.
- **Recommendation:** 50 vacancies and 200 profiles across at least 5 families, each vacancy graded against at least 20 candidates. This covers both the RFP minimum (40 × 20) and the technical reference (50 jobs, 200 CVs). Synthetic generation makes the larger set cheap.
- **Alternatives:** the RFP minimum only (meets the letter, less stable per family); larger sets (more stable, longer grading runs).
- **Timing:** before dataset generation (MS-3).

## ADRs · ADR-001…ADR-021

- **Why it matters:** the ADRs fix the architecture. Most are already implemented in MS-0 and MS-1, so rejecting one causes rework.
- **Recommendation:** accept ADR-001…ADR-018, ADR-020 and ADR-021 as written (doc 06). **Amend ADR-019:** the built design system uses CSS custom properties and logical CSS in `@makanna/ui`, not Tailwind; Radix is not yet used. Either accept the built approach (recommended: it works, passes the RTL lint and has full visual coverage) or adopt Tailwind and Radix in MS-2 at a migration cost.
- **Provider-dependent:** ADR-016 (managed containers, no Kubernetes) is confirmed by the implementing company when the provider is chosen.
- **Timing:** at Gate 1.

## CF-12 · Real-user usability testing (contractual deviation)

- **Why it matters:** the RFP foresees real-user testing; simulation cannot prove real users succeed.
- **Recommendation:** accept the substitute (round R1 done; R2 and R3 planned) and reinstate real-user testing as a dated activity in the pilot.
- **Alternatives:** accept with no date (lowest effort, highest residual risk); reinstate now (needs recruiting participants, which the project rules exclude for this stage).
- **Timing:** at Gate 1. No build impact.

## CF-13 · Expert-graded reference dataset (contractual deviation)

- **Why it matters:** Gate 2 quality figures depend on who graded the data.
- **Recommendation:** accept the synthetic dataset with rubric and AI-assisted grading for Gate 2, and require an expert spot-check (for example 10 % of pairs) before go-live.
- **Alternatives:** accept fully synthetic through go-live (quality claims stay unproven on real data); reinstate full expert grading (needs the Client's labelling experts).
- **Timing:** at Gate 1.

## CF-14 · Human UAT (contractual deviation)

- **Why it matters:** acceptance by real users is the RFP's last check before go-live.
- **Recommendation:** accept the automated scenario suite for Gate 3 readiness, plus a short human UAT with the Client's own staff in the pilot.
- **Alternatives:** automated only (acceptance never confirmed by people); reinstate full UAT before Gate 3.
- **Timing:** at Gate 1.

## OD-27 · Open nominations after consent withdrawal (proposed)

- **Question:** when a seeker withdraws consent for matching, what happens to nominations already in progress?
- **Why it matters:** C7.2 requires withdrawal to take effect within 24 hours, but nominations may already be with an establishment, or at interview or offer stage. Closing them silently could cost the seeker a job they want; continuing silently ignores the withdrawal.
- **Recommended safe default:**
  1. Stop all new matching at once (within 24 hours at most) and remove the seeker from pools and reviewer queues. This follows from BR-05 regardless of the decision.
  2. Close nominations not yet shared with an establishment, with reason code `consent_withdrawn`.
  3. Pause nominations already shared. The establishment sees "paused by the candidate" and no new data, and nobody can advance the stage.
  4. Ask the seeker, for each paused nomination, whether to continue it under a nomination-specific consent or to withdraw. Nothing is decided for them.
  5. Audit every step (BR-08). A deletion request (DSR) still overrides all of this.
- **Alternatives:** close everything (simple, but the seeker may lose an offer they wanted); keep everything open (ignores the withdrawal for active nominations and is legally weaker).
- **Timing:** configurable; required before real personal data (pilot). Nothing is built until decided, except step 1, which BR-05 already requires.

## OD-28 · Publishing a shortlist with undecided candidates (proposed, R1 F-05)

- **Question:** may a reviewer publish a shortlist while some candidates have no decision?
- **Why it matters:** blocking publication delays employers; publishing silently can lose candidates who were never looked at.
- **Recommended safe default:** allow publishing. Undecided candidates are **never shared**, stay in the reviewer's queue as pending with the service-level reminder, and the publish dialog names how many remain (already in the prototype). Only an explicit approval shares a candidate (BR-01), and nothing is rejected automatically (BR-02). Every publication records the undecided count in the audit log.
- **Alternatives:** require a decision on every candidate first (strictest, slower lists); allow and drop the undecided from the queue (fast, but candidates are lost without a human decision, which conflicts with BR-02 in spirit).
- **Timing:** configurable (`publish_requires_all_decided`, default off; `keep_undecided_in_queue`, default on); required before the reviewer workspace is built (MS-4).
