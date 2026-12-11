# R1 rubric and results

## Rubric (fixed for R1–R3)

| Code | Check |
|---|---|
| N1–N10 | Nielsen heuristics (status visibility, match to real world, control, consistency, error prevention, recognition, efficiency, minimalism, error recovery, help) |
| X1 | One primary action per screen; next step obvious (doc 17 §2) |
| X2 | Human decision stays visible: no automatic rejection wording; disclaimer where a recommendation appears |
| T1 | Reasons with quoted evidence on every candidate view |
| T2 | Approved-by line on anything an employer sees |
| T3 | Version stamp (model, scoring config) on recommendations |
| T4 | Reviewer sees masked identity only (OD-19 baseline) |
| A1 | Arabic UI rules (doc 10 §8): masdar buttons, imperative hints, no «تم + مصدر», «تعذّر», correct duals and plurals, `<bdi>` for numbers and ids |
| A2 | Layout mirrors correctly; icons that imply direction are mirrored |
| P1 | Private initiative: no government logos or endorsement wording; footer disclaimer present |

## Results by screen group (Arabic and English)

✓ pass · ✗ finding (see report §3) · — not applicable

| Screen group | N | X1 | X2 | T1 | T2 | T3 | T4 | A1 | A2 | P1 | Findings |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Prototype index | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | F-02 (fixed) |
| EM-01/02 register, pending | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | — |
| EM-03 dashboard | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | — |
| EM-05 new vacancy | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | — |
| EM-06 classification | ✗ N3 | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | F-03 |
| EM-07 vacancy file | ✓ | ✓ | ✓ | — | ✓ | — | — | ✓ | ✓ | ✓ | — |
| EM-08 candidate file | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | — |
| RV-01 queue, RV-06 history | ✓ | ✓ | — | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| RV-03 workspace, dialogs | ✗ N5, N8 | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | F-04, F-05 (fixed) |
| SH-05/SH-03 invite, sign-in, OTP | ✗ N3, N4 | ✓ | — | — | — | — | — | ✗ | ✓ | ✗ | F-01 (fixed), F-09, F-11 (fixed) |
| SK-01 consents | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | F-06 |
| SK-02…SK-05 home, CV, skills, profile | ✓ | ✓ | — | ✓ | — | — | — | ✓ | ✓ | ✓ | — |
| SK-06 privacy | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | — |
| SK-07 nominations, detail | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | F-08 |
| SK-08 interview, offer, joining | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | — |
| Mobile seeker tabs, employer drawer | ✓ | ✗ | — | — | — | — | — | ✓ | ✓ | ✓ | F-07 |

The P1 failure on sign-in screens was the missing brand and footer context (F-01), not a government mark.
