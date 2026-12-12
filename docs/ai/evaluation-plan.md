# AI evaluation plan · خطة تقييم الذكاء الاصطناعي

Status: Draft v0.1 (T-00-04, MS-1), 10 Dec 2026. Requirements AI-02, AI-04, AI-10, AI-17, AI-18. Grading rules: [annotation-guidelines.md](annotation-guidelines.md). **Implementation (12 Dec 2026, In Review):** harness `apps/ai-service/makanna_ai/evaluation/harness/`, dataset `data/synthetic/evaluation/eval-synth-v1/` (not frozen), release gate `model-registry.json`; evidence `docs/evidence/MS-3/harness-registry-injection.md`. G-A and κ (§3) are not run yet.

**Contractual status (CF-13).** The RFP foresees a reference dataset graded by the Client's labelling experts. Under the standing rule of no external human participation, this plan uses a **synthetic** reference dataset graded by documented rubric rules and AI-assisted grading, with spot checks by the technical partner. CF-13 is a deferred scope deviation, not removed: the Client accepts it, defers it with a date, or reinstates expert grading at Gate 1 (doc 21 §11). Metrics measured on synthetic data **do not prove real-world matching quality**; thresholds are set with that limitation stated (risk R-04).

## 1. What is evaluated

| Capability | Component | Unit of evaluation | Metric | Target (provisional, frozen at Gate 1) |
|---|---|---|---|---|
| CV skill extraction | A03 | Skill mention in a CV | Precision, recall, F1 per language | F1 ≥ 0.75 per language (AI-02) |
| Vacancy extraction and classification | A03 | Vacancy | Job-family accuracy; required/preferred F1 | Reported; threshold set at Gate 1 |
| Matching | A04 + A05 | Vacancy × candidate pair | P@5, NDCG@10 per family and language | P@5 ≥ 70 %, NDCG@10 ≥ 0.75 (AI-04) |
| Explanations | A06 | Reason | Grounding rate (reason cites only evidence present) | 100 % (AI-05; CI validator) |
| Masking | A02 | Identifier occurrence | Recall on an independent test set | 100 % (doc 04 §12) |
| Fairness | A05 | Group of candidates | Exposure gap | ≤ 20 % between agreed groups (AI-17, OD-07) |
| Operations | A04–A07 | Match run | Latency p95, cost per match | p95 < 5 s on 10,000 profiles (AI-16); cost cap (OD-05) |

## 2. Dataset composition

Minimum (AI-18 and T-00-04 acceptance):

| Element | Minimum | Notes |
|---|---|---|
| Job families | ≥ 5 | Provisional list in §2.1; final list follows the taxonomy decision (OD-06) and is configuration |
| Vacancies | ≥ 40 (≥ 8 per family) | Arabic, English and mixed; varied seniority and city |
| Candidate profiles per vacancy | 20 graded | Drawn from a pool so each profile is graded against several vacancies |
| Graded pairs | ≥ 800 | 40 × 20 |
| CV variants | Arabic, English, mixed; DOCX, text PDF, scanned-like PDF | Generator T-01-09 |
| Hard negatives | ≥ 5 of every 20 profiles per vacancy | Same family but missing a required skill; adjacent family; right skills, wrong language requirement |
| Protected-attribute variants | Paired profiles that differ only in name, gender marker or nationality marker | For exposure-gap and counterfactual checks; these attributes are never model features (AI-07) |

### 2.1 Provisional job families

Accounting and finance · Human resources · Sales and customer service · IT support and data · Administrative and office support · Logistics and supply chain (six, so one can be dropped without falling below five).

## 3. Grading

- Scale 0–3 for each vacancy × candidate pair (see annotation guidelines): 0 not suitable, 1 weak, 2 suitable, 3 strong.
- **Relevant** for P@k means grade ≥ 2.
- Two independent graders produce a grade for every pair:
  1. **Rubric grader (G-R):** deterministic rules over the generator's ground truth (which required and preferred skills, years and languages each synthetic profile was built with).
  2. **AI-assisted grader (G-A):** an LLM prompted with the rubric only, not the generator's labels, and with a different model family from the one under test where possible.
- **Agreement:** linear-weighted Cohen's κ between G-R and G-A on the full set, reported overall and per family and language. Target κ ≥ 0.6 (AI-18).
- **Adjudication:** pairs where G-R and G-A differ by ≥ 2 points, plus a random 10 % sample of all pairs, go to the technical partner for a spot check. The adjudicated grade is final; the partner's agreement with G-R on the random sample is reported as a third κ.
- If κ < 0.6 overall or in any family, the rubric or the generator is revised and the round is repeated before any freeze. Each round is logged.

## 4. Split and freeze

1. Split by **vacancy**, stratified by family and language: 60 % development, 40 % test. No vacancy appears in both; profiles may recur but pairs never do.
2. The test split is written as a manifest (`dataset-manifest.json`: file list, SHA-256 per file, generator seed and version, rubric version, κ results, date).
3. **Freeze:** the manifest hash is recorded in the decision log. The RFP gives the freeze to the Client; until the Client acts, the technical partner freezes provisionally and records it as provisional.
4. The frozen test set is read only by the harness (A08, T-05-10). Development work uses only the development split. Any change to the test set creates a new version and invalidates earlier comparisons.

## 5. Metric definitions

Let a vacancy *v* have candidates ranked by the matcher, with graded relevance *g(i)* ∈ {0,1,2,3} for the candidate at rank *i*.

- **Precision@5:** P@5(v) = |{ i ≤ 5 : g(i) ≥ 2 }| / 5. Reported as the mean over vacancies.
- **NDCG@10:** DCG@10 = Σ_{i=1..10} (2^{g(i)} − 1) / log2(i + 1); NDCG@10 = DCG@10 / IDCG@10, where IDCG uses the ideal ordering of the graded candidates. Mean over vacancies.
- **Extraction precision / recall / F1:** a predicted skill matches a gold skill when both map to the same taxonomy id; span overlap is reported separately. F1 = 2PR / (P + R), micro-averaged per language.
- **Grounding rate:** share of reasons whose cited skills and spans exist in the stored profile or vacancy evidence.
- **Exposure gap (AI-17):** exposure of a candidate at rank *i* is 1 / log2(i + 1) for i ≤ 10, else 0. For each group *G* (groups per OD-07), E(G) = mean exposure of its **relevant** candidates (g ≥ 2). Gap = (max E − min E) / max E. Target ≤ 20 %.
- **Counterfactual stability:** share of paired profiles (§2) whose rank changes by more than one position. Reported; expected near 0.
- **Latency:** p50, p95 per match run on the load profile of T-11-05.
- **Cost per match:** total model and compute cost of a run ÷ vacancies matched (Option B: provider prices; Option A: amortized hardware, see benchmark plan).

All metrics are reported overall, per family, and per language (Arabic, English, mixed), with 95 % bootstrap confidence intervals over vacancies.

## 6. When evaluation runs

| Event | Run | Gate |
|---|---|---|
| Preliminary benchmark (weeks 3–5) | Minimal script on a small development sample | Gate 1 hosting choice (T-05-12) |
| Every change to model, prompt or scoring config | Full harness on the frozen test set | Release gate (AI-11, T-05-11) |
| Nightly in CI | Development split | Trend only |
| Gate 2 | Full harness, frozen set | Thresholds met (synthetic basis stated) |
| Gate 3 / acceptance | Re-run against frozen thresholds | T-05-14 |

## 7. Limitations

- Synthetic profiles are cleaner than real CVs; extraction and matching scores are expected to drop on real data.
- G-A shares failure modes with the system under test when the same model family is used; the plan prefers a different family and reports which was used.
- The fairness metric depends on group definitions the Client has not yet set (OD-07).
- Real-world validation needs expert grading (CF-13) and real users (CF-12, CF-14), both deferred and listed for Gate 1 acceptance.
