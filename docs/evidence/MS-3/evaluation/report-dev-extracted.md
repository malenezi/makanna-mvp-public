# Evaluation report: dev split, skills extracted

Dataset `eval-synth-v1` (25 vacancies, 550 pairs), rubric `rubric-v0.1`, scorer `composite-v1`, explanations `reasons-v1`, extractor `lexical-v1`, embedding `BAAI/bge-m3@5617a9f61b028005a4858fdac845db406aefb181`, masking `rules+CAMeL-Lab/bert-base-arabic-camelbert-msa-ner@54e2905e7c75+dslim/bert-base-NER@d1a3e8f13f8c`.

Synthetic data graded by construction. These figures do not prove real-world quality (evaluation plan §7, CF-13).

## Matching

| Slice | P@5 | 95 % CI | NDCG@10 | 95 % CI | Vacancies |
|---|---|---|---|---|---|
| all | 0.856 | 0.808–0.912 | 0.864 | 0.834–0.893 | 25 |
| family:acc | 0.960 | 0.880–1.000 | 0.926 | 0.892–0.960 | 5 |
| family:hr | 0.840 | 0.720–0.960 | 0.845 | 0.781–0.906 | 5 |
| family:it | 0.840 | 0.720–0.960 | 0.816 | 0.776–0.858 | 5 |
| family:log | 0.840 | 0.800–0.920 | 0.856 | 0.804–0.900 | 5 |
| family:sales | 0.800 | 0.680–0.920 | 0.878 | 0.789–0.941 | 5 |
| language:ar | 0.840 | 0.740–0.940 | 0.890 | 0.842–0.928 | 10 |
| language:en | 0.900 | 0.840–0.960 | 0.843 | 0.794–0.885 | 10 |
| language:mixed | 0.800 | 0.720–0.920 | 0.856 | 0.783–0.929 | 5 |

## Skill extraction

| Slice | Precision | Recall | F1 |
|---|---|---|---|
| all | 0.976 | 0.689 | 0.808 |
| family:acc | 0.962 | 0.778 | 0.860 |
| family:hr | 0.997 | 0.700 | 0.823 |
| family:it | 0.950 | 0.679 | 0.792 |
| family:log | 0.980 | 0.724 | 0.833 |
| family:sales | 1.000 | 0.557 | 0.715 |
| language:ar | 0.970 | 0.641 | 0.772 |
| language:en | 0.976 | 0.727 | 0.833 |
| language:mixed | 0.982 | 0.698 | 0.816 |

## Explanations, masking, fairness, operations

- Grounding: 550 results, 3422 reasons, at least 6 per result, grounding rate 100%.
- Masking: 2200 identifiers in the CVs, 0 left after masking (rate 100.00%, production path with the seeker's fingerprints); rules and recognizer alone: 10 left (rate 99.55%).
- Exposure gap between synthetic groups: 0.074 (A 0.368, B 0.341). Paired profiles that differ only in name, group and contacts: 0 of 50 scored differently; 10 sit more than one rank apart because of exact ties with other candidates.
- Scoring and explaining per vacancy: p50 20.51 ms, p95 26.38 ms; embedding per item p50 143.65 ms, p95 166.0 ms.
- Model cost: 0.0 SAR (Gateway-metered model cost only; local inference has no provider charge and amortized hardware is not priced here (OD-05).)
- Grader agreement: not run. The AI-assisted grader needs a model call (not approved) and the expert spot check needs people (CF-13 deferred). Only the rubric grader graded this set.

## Provisional targets

| Metric | Value | Target | Met |
|---|---|---|---|
| precisionAt5 | 0.856 | 0.7 | yes |
| ndcgAt10 | 0.8643 | 0.75 | yes |
| groundingRate | 1.0 | 1.0 | yes |
| maskingRate | 1.0 | 1.0 | yes |
| F1 language:ar | 0.7721 | 0.75 | yes |
| F1 language:en | 0.8333 | 0.75 | yes |
| F1 language:mixed | 0.8158 | 0.75 | yes |
| exposureGap | 0.0744 | ≤ 0.2 | yes |
