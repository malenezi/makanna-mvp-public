# DPIA technical input · مدخلات تقنية لتقييم الأثر على حماية البيانات

Status: Draft v0.1 (T-00-08). Prepared for the Client's DPIA (قر-17). The DPIA is a precondition for real personal data (SEC-05); until then every environment runs on synthetic data.

## 1. Why a DPIA is needed

- Large-scale processing of job seekers' personal data, including CVs.
- AI-assisted profiling (skill extraction and ranking) that affects access to employment opportunities. The SDAIA October 2026 draft lists automated decisions affecting individuals and emerging technologies as DPIA triggers.
- Mitigating factor: **no automated decision**. Every shortlist is approved by a human reviewer before an employer sees it (BR-01), and the seeker decides on interviews and offers.

## 2. Processing description

See [ropa.md](ropa.md) for activities and the [residency map](../security/data-flow-residency.md) for flows (F-1…F-19). Key design facts:

| Topic | Design |
|---|---|
| Collection | Invitation-only pilot; seeker provides profile and CV; no scraping, no third-party sources |
| Minimization | Employer views show only what the shortlist needs; national ID not collected unless a decision requires it |
| AI | Masked text only reaches models; models are self-hosted (Option A) or an in-Kingdom managed endpoint (Option B); no training on user data |
| Explainability | Reasons from reason codes with evidence spans; "how matching works" page (SH-08) |
| Human oversight | Reviewer approval, mandatory reasons for changes, overrides preserved |
| Rights | Access, correction, deletion, copy through SK-12/SK-13; withdrawal stops use ≤ 24 h |
| Security | See [threat model](../security/threat-model.md) |
| Residency | All personal data in the Kingdom |

## 3. Risks to individuals and mitigations

| # | Risk | Likelihood / severity (before) | Mitigation | Residual |
|---|---|---|---|---|
| R-1 | Unfair ranking (language, gender, region, institution) | M / H | Skills-based features; no protected attributes as features; exposure-gap metric per group (OD-07); evaluation per language and family; reviewer oversight | L–M; monitored |
| R-2 | Wrong skill extraction harms a candidate | M / M | Spans and confidence visible; seeker edits own skills; reviewer can add candidates | L |
| R-3 | Disclosure to employers before approval | L / H | BR-01 enforced in read models and RLS; tests | L |
| R-4 | Data reaches a model provider abroad | L / H | Masking verifier; in-Kingdom allow-list; residency map | L |
| R-5 | Data kept after withdrawal | M / M | Deletion saga across stores; SLA monitor | L |
| R-6 | Breach of CV store | L / H | Encryption, presigned URLs, column encryption, least privilege, monitoring, breach procedure | L |
| R-7 | Seeker misunderstands AI role | M / M | Plain-language disclosure; disclaimer on AI output; decision stays with people | L |
| R-8 | Function creep (data reused for other purposes) | L / M | Per-purpose consent; purpose recorded on each processing job; analytics without personal data | L |
| R-9 | Regulatory exposure (pilot guidance) | M / M | No public posting, no open registration, no fees until legal opinion | L |

## 4. Open inputs for the DPO

1. Legal basis per activity (RoPA `LB-?`).
2. Retention per class (OD-08, `R-?`).
3. Whether `share_with_employer` is a separate consent or part of `matching`.
4. Whether national ID is collected at all in the MVP.
5. Groups and thresholds for the exposure-gap metric (OD-07).
6. Confirmation that the CF-12/13/14 deferrals (no real-user testing in the MVP build) are acceptable for the DPIA timeline.
