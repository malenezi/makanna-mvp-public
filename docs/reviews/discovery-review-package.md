# Discovery drafts · review package (T-00-02 … T-00-10)

Prepared 10 Dec 2026 for Prof. Mamdouh (technical partner). All nine drafts are **In Review**. None is marked Completed until the review and, where needed, the Client's acceptance is recorded in doc 13 §3.

**How to use this package.** Each row says what the draft settles, what Claude recommends, what is still assumed, and who must accept it. "Internal" means the technical partner can accept it as a project decision. "Client" means it needs the Client's written approval (usually at Gate 1). To accept, reply with the IDs; Claude then records your acceptance as the evidence line and sets the status.

## Summary

| Task | Draft | Acceptance by | Recommendation |
|---|---|---|---|
| T-00-02 | Threat model | Internal | Accept as v1.0 for build; re-run when the provider is chosen |
| T-00-03 | Data-flow and residency map | Internal now; provider rows at contracting | Accept as v1.0; four provider checks stay open by design |
| T-00-04 | Evaluation plan, annotation guidelines | Client (dataset, thresholds) | Accept the method internally; send OD-13 and thresholds to Gate 1 |
| T-00-05 | Analytics event plan | Internal | Accept as v1.0 |
| T-00-06 | Model benchmark plan | Internal | Accept; preliminary results now exist (T-05-12) |
| T-00-07 | Taxonomy assessment | Client (OD-06) | Accept internally; Client decides OD-06 |
| T-00-08 | Privacy pack (RoPA, DPIA input, breach procedure, consent texts) | Client (DPO, DPIA) | Accept as technical input; legal bases and retention stay placeholders |
| T-00-09 | Scope document and user stories | Client | Your review, then send in the Client package |
| T-00-10 | Decision pack and legal questions | Client (decisions); you (sending the questions) | Your review, then send in the Client package |

## Detail

### T-00-02 · Threat model (`docs/security/threat-model.md`)

- **Addresses:** SEC-01…SEC-06, OWASP ASVS L2 and LLM Top 10; doc 13 criterion: every container and trust boundary covered, each threat with a mitigation and task.
- **Status of criteria:** met. STRIDE per container across trust boundaries TB-1…TB-8; each threat has a mitigation, a task link and a status (In place, Planned, Contract).
- **Recommendation:** accept as v1.0 for the build.
- **Open assumptions and risks:** provider controls (WAF, KMS, backups, network isolation) are requirements until the provider is chosen, so the model must be re-run then. Reviewer TOTP is recommended but not decided. Breach duties may change with SDAIA's October 2026 draft amendments.
- **Acceptance:** internal.

### T-00-03 · Data-flow and residency map (`docs/security/data-flow-residency.md`)

- **Addresses:** N7 and RFP §4.9 (all personal data in the Kingdom); criterion: every flow, store and model call shown with location; no out-of-Kingdom path.
- **Status of criteria:** met for the design. Flows F-1…F-19 and every store are mapped; no out-of-Kingdom path carries personal data.
- **Recommendation:** accept as v1.0.
- **Open assumptions and risks:** four checks stay open until contracting: the provider's KSA region for every store, the gateway allow-list, observability sinks, and SMS and email providers. Cross-region DR is out of MVP scope.
- **Acceptance:** internal now; the provider rows are completed by the implementing company.

### T-00-04 · Evaluation plan and annotation guidelines (`docs/ai/evaluation-plan.md`, `annotation-guidelines.md`)

- **Addresses:** AI-02, AI-04, AI-10, AI-17, AI-18; criterion: dataset ≥ 40 vacancies × 20 profiles × ≥ 5 families, 0–3 grading, κ ≥ 0.6 procedure, split and freeze protocol, metric formulas.
- **Status of criteria:** met as a written method.
- **Recommendation:** accept the method internally. Send the dataset size (OD-13) and the quality thresholds (AI-02, AI-04, AI-17, OD-07) to Gate 1.
- **Open assumptions and risks:** the reference dataset is synthetic and graded by rules and an AI grader, so expert grading (CF-13) stays deferred. Scores on synthetic data will overstate real-world quality. Fairness groups are undefined until OD-07.
- **Acceptance:** Client for OD-13, the thresholds and CF-13.

### T-00-05 · Analytics event plan (`docs/product/analytics-events.md`)

- **Addresses:** UX-06 and SEC-05 (no personal data in analytics); criterion: events per journey with properties, and a PII review checklist.
- **Status of criteria:** met.
- **Recommendation:** accept as v1.0.
- **Open assumptions and risks:** the analytics sink must be in the Kingdom (provider pending). Events carry buckets, not identifiers.
- **Acceptance:** internal.

### T-00-06 · Model benchmark plan (`docs/ai/model-benchmark-plan.md`)

- **Addresses:** OD-05 inputs (hosting option and cost); criterion: candidate models with licences, metrics, hardware sizing method, cost model.
- **Status of criteria:** met. Preliminary results now exist under option (a), in `docs/ai/model-benchmark-report.md` (T-05-12).
- **Recommendation:** accept.
- **Open assumptions and risks:** 7B-class Arabic models (Jais, ALLaM, Falcon-H1 Arabic) need a GPU machine (option c) or contracted compute (option d). Licences must be re-verified on model cards before production. Costs are ranges until a provider is chosen.
- **Acceptance:** internal.

### T-00-07 · Taxonomy assessment (`docs/product/taxonomy-assessment.md`)

- **Addresses:** A2, TR-04, OD-06; criterion: availability, licence, format and mapping effort per source, plus a recommendation.
- **Status of criteria:** met.
- **Recommendation:** two layers joined through ISCO-08: Saudi occupation codes for vacancies, and ESCO v1.2 skills (which have Arabic labels), plus a small curated local extension.
- **Open assumptions and risks:** the Saudi code list may only be available as PDF. ESCO's Arabic labels are uneven. ESCO reuse terms need counsel's confirmation before production import.
- **Acceptance:** Client (OD-06, due week 3).

### T-00-08 · Privacy pack (`docs/privacy/`)

- **Addresses:** SEC-01 (PDPL: RoPA, DPIA, breach procedure) and C7.1; criterion: each processing activity mapped to purpose, legal-basis placeholder, retention placeholder (OD-08) and store.
- **Status of criteria:** met. RoPA activities P-01…P-17; DPIA technical input; a breach procedure with the 72-hour SDAIA notification; consent texts in Arabic and English.
- **Recommendation:** accept as technical input. It is not legal advice.
- **Open assumptions and risks:** legal bases (LB-?) and retention periods (R-?) remain placeholders until the DPO, the DPIA and the legal opinion fix them. The controller's identity in each operating model depends on legal question 5. Consent texts must not be published until counsel reviews them.
- **Acceptance:** Client (DPO and DPIA). The DPIA is a precondition for real personal data, not for the build.

### T-00-09 · Scope document and user stories (`docs/requirements/scope.md`, `user-stories.md`)

- **Addresses:** the RFP phase-1 deliverable; criterion: Client approves the scope (week 3); every story traces to a requirement and a screen.
- **Status of criteria:** traceability met (every C-requirement is covered, checked by script). Client approval is pending.
- **Recommendation:** after your review, send the Client review package (scope plus legal questions), which Claude has prepared but not sent.
- **Open assumptions and risks:** the thresholds are provisional until Gate 1. CF-12/13/14 are presented as deviations for acceptance, not as removals.
- **Acceptance:** Client.

### T-00-10 · Decision-resolution pack and legal questions (`docs/decisions/pack.md`)

- **Addresses:** the Gate D bundle, the Gate 1 AI decisions, the legal opinion, the calendar; criterion: each decision has options, implications, owner and needed-by week; legal questions sent in week 1.
- **Status of criteria:** options and implications met. The legal questions have not been sent: that is an outward action for you.
- **Recommendation:** review, then send. The Gate 1 subset is expanded in `docs/governance/GATE1_DECISION_REGISTER.md`.
- **Open assumptions and risks:** the legal opinion is non-blocking for the build but blocks production defaults for OD-01, OD-21 and OD-22. Proposed OD-27 and OD-28 are new and need the Client's decision.
- **Acceptance:** Client for the decisions; you for sending the questions.
