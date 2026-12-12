# Evaluation report: test split, skills extracted

Dataset `eval-synth-v1` (15 vacancies, 330 pairs), rubric `rubric-v0.1`, scorer `composite-v1`, explanations `reasons-v1`, extractor `lexical-v1`, embedding `BAAI/bge-m3@5617a9f61b028005a4858fdac845db406aefb181`, masking `rules+CAMeL-Lab/bert-base-arabic-camelbert-msa-ner@54e2905e7c75+dslim/bert-base-NER@d1a3e8f13f8c`.

Synthetic data graded by construction. These figures do not prove real-world quality (evaluation plan §7, CF-13).

## Matching

| Slice | P@5 | 95 % CI | NDCG@10 | 95 % CI | Vacancies |
|---|---|---|---|---|---|
| all | 0.907 | 0.827–0.973 | 0.881 | 0.850–0.911 | 15 |
| family:acc | 0.867 | 0.800–1.000 | 0.849 | 0.736–0.966 | 3 |
| family:hr | 0.867 | 0.600–1.000 | 0.886 | 0.840–0.963 | 3 |
| family:it | 1.000 | 1.000–1.000 | 0.899 | 0.843–0.936 | 3 |
| family:log | 0.867 | 0.600–1.000 | 0.897 | 0.857–0.943 | 3 |
| family:sales | 0.933 | 0.800–1.000 | 0.874 | 0.818–0.905 | 3 |
| language:ar | 1.000 | 1.000–1.000 | 0.890 | 0.841–0.936 | 5 |
| language:en | 0.840 | 0.720–0.960 | 0.855 | 0.790–0.906 | 5 |
| language:mixed | 0.880 | 0.760–1.000 | 0.898 | 0.862–0.934 | 5 |

## Skill extraction

| Slice | Precision | Recall | F1 |
|---|---|---|---|
| all | 0.980 | 0.679 | 0.802 |
| family:acc | 0.987 | 0.783 | 0.873 |
| family:hr | 0.980 | 0.702 | 0.818 |
| family:it | 0.943 | 0.646 | 0.767 |
| family:log | 1.000 | 0.705 | 0.827 |
| family:sales | 0.987 | 0.555 | 0.710 |
| language:ar | 0.968 | 0.629 | 0.763 |
| language:en | 0.983 | 0.731 | 0.839 |
| language:mixed | 0.988 | 0.678 | 0.804 |

## Explanations, masking, fairness, operations

- Grounding: 330 results, 2097 reasons, at least 6 per result, grounding rate 100%.
- Masking: 1320 identifiers in the CVs, 0 left after masking (rate 100.00%, production path with the seeker's fingerprints); rules and recognizer alone: 8 left (rate 99.39%).
- Exposure gap between synthetic groups: 0.054 (A 0.361, B 0.382). Paired profiles that differ only in name, group and contacts: 0 of 30 scored differently; 9 sit more than one rank apart because of exact ties with other candidates.
- Scoring and explaining per vacancy: p50 21.85 ms, p95 29.53 ms; embedding per item p50 145.02 ms, p95 181.32 ms.
- Model cost: 0.0 SAR (Gateway-metered model cost only; local inference has no provider charge and amortized hardware is not priced here (OD-05).)
- Grader agreement: not run. The AI-assisted grader needs a model call (not approved) and the expert spot check needs people (CF-13 deferred). Only the rubric grader graded this set.

## Provisional targets

| Metric | Value | Target | Met |
|---|---|---|---|
| precisionAt5 | 0.9067 | 0.7 | yes |
| ndcgAt10 | 0.881 | 0.75 | yes |
| groundingRate | 1.0 | 1.0 | yes |
| maskingRate | 1.0 | 1.0 | yes |
| F1 language:ar | 0.7626 | 0.75 | yes |
| F1 language:en | 0.8385 | 0.75 | yes |
| F1 language:mixed | 0.8039 | 0.75 | yes |
| exposureGap | 0.0543 | ≤ 0.2 | yes |
