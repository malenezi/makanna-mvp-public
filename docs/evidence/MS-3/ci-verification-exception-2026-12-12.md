# Temporary verification exception: PRs 49 to 57 merged into `develop` without CI (12 Dec 2026)

**Status: open. Required CI has not run on this code.** This is a fourth, separate temporary exception, recorded as D-21. It is not a successful CI run, and local results do not replace CI. D-13 (PRs 33 to 44), D-14 (PRs 45 and 46) and D-18 (PR 48) stay open alongside it.

## Why CI is unavailable

GitHub Actions refuses every job on this repository for an account billing reason: "(GitHub Actions billing refusal; exact message withheld in the public copy)" Every check on PRs 49 to 57 failed this way before any step ran (for example PR 57 at 12:43 UTC on 12 Dec). A comment on each PR records it.

## Authority and scope

On 12 Dec 2026 at 13:12 UTC Prof. Mamdouh chose "Merge 49–57 now, record D-21" on the decision card "Authorize merging PRs 49 to 57 into develop without CI, under a recorded exception?". This followed the 08:39 UTC mandate to close MS-2 and MS-3 and merge completed PRs into `develop` in dependency order. Not authorized by this exception: any change to `main` (that still goes through a `develop`→`main` pull request Prof. Mamdouh reviews), or any public sync.

## Pull requests and commits covered (dependency order)

| PR | Branch | Task | Head merged |
|---|---|---|---|
| 49 | `feature/T-05-04-clamav` | T-05-04 real ClamAV scanner, trust levels, official signatures | `d5bdc17` |
| 50 | `feature/T-05-05-skill-extraction` | T-05-05 skill extraction with evidence spans | `a2d5ed6` |
| 51 | `feature/T-05-06-vacancy-extraction` | T-05-06 vacancy extraction | `34cbfc3` |
| 52 | `feature/T-05-02-ner-models` | T-05-02 ONNX NER for person names | `2f2b4a7` |
| 53 | `feature/T-05-07-embeddings` | T-05-07 BGE-M3 local embeddings | `3303cdd` |
| 54 | `feature/T-05-08-matcher` | T-05-08 composite matcher, flag-only eligibility (D-20) | `9b7b4a8` |
| 55 | `feature/T-05-09-explanations` | T-05-09 grounded explanations | `197a84c` |
| 56 | `feature/T-05-10-evaluation-harness` | T-05-10, T-05-11, T-11-04 evaluation harness and registry gate | `e30142f` |
| 57 | `feature/T-05-02-privacy-gaps` | privacy gaps 4 to 7, ingestion limits, CV SLA metric, Arabic/English OCR, QA scans, D-22 licences, D-23 name-part fingerprints, this record | `61a61bb` (contains this record; `develop` was fast-forwarded to it at 13:52 UTC) |

Each merge was a fast-forward of `develop` to the PR head, in the order above; no rebase, no force-push, and every branch is kept.

## What was checked locally

All results below are local runs in the build container, not CI.

| Check | Result |
|---|---|
| AI service (pytest, with Tesseract 5.3.4, ONNX NER and BGE-M3) | 492 passed, 7 skipped |
| AI service ruff, ruff format, mypy | clean |
| Core unit (Vitest), typecheck, lint | 480 passed; typecheck and lint clean |
| Core integration (PostgreSQL 16 + pgvector, fresh database) | 198 passed, 1 skipped |
| Web build and tests | build OK, 17 passed (PR 57 head before D-23; D-23 does not touch the web app) |
| Root lint (Prettier, RTL, synthetic fixtures, links, provider names) | pass |
| Evaluation harness with real local models, registry gate | rerun after D-23 (`evaluation/run-log-2026-12-12-name-parts.txt`): P@5 0.856 dev / 0.907 test with extracted skills, 1.000 with confirmed skills, masking 1.000, grounding 1.00, unchanged; recorded, `registry check` passes |
| OCR evaluation (90 synthetic scans) | rerun after D-23: 90/90 read, 0 of 360 identifiers left unmasked (`ocr-arabic-english.md`) |
| Secret scan (gitleaks 8.28.0, full history) | clean with the documented test-vector allowlist (`security/qa-security-scans-2026-12-12.md`) |
| `pnpm audit --prod`, `pip-audit` | no known vulnerabilities in production dependencies; 23 dev-only advisories open |
| SBOM (CycloneDX) | generated for the AI service and JS production dependencies |
| Licence checks (JS and Python) | pass, with the ten exceptions approved in D-22 |

## Checks still outstanding

- The full required CI pipeline on `develop`, including the sign-in and increment journeys and Storybook visual checks.
- **CodeQL** (JavaScript/TypeScript and Python): not run anywhere; CI is refused and the CodeQL CLI on a private repository needs GitHub Code Security.
- **Secret scanning, SBOM and licence checks as run in CI.**

## Closing this exception

Once billing is restored, rerun the full CI on `develop` with these commits included. Fix anything it finds in a new pull request, and record the results here and in D-21. Until then this code stays private: no `main` change and no public sync.
