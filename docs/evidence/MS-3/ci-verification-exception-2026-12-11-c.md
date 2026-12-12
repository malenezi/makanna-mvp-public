# Temporary verification exception: PR 48 merged into `develop` without CI (11 Dec 2026)

**Status: open. Required CI has not run on this code.** This is a third, separate temporary exception, recorded as D-18. It is not a successful CI run, and local results do not replace CI. D-13 (PRs 33 to 44) and D-14 (PRs 45 and 46) stay open alongside it.

## Why CI is unavailable

GitHub Actions refuses every job on this repository for an account billing reason: "(GitHub Actions billing refusal; exact message withheld in the public copy)" Every check on PR 48 failed this way at 17:32 UTC, before any step ran.

## Authority and scope

On 11 Dec 2026 (17:36 UTC) Prof. Mamdouh asked for a review of PR 48 against named points, and for a merge into `develop` if the review was satisfactory, with the CI limitation and the local verification recorded accurately. Not authorized: any change to `main`, or any publication or sync of the public repository.

## Commits covered

PR 48, `feature/T-06-02-cv-processing`:

- `0a3325e`: core and AI service CV processing with consent re-checks and identifier fingerprints (T-06-02 slice A)
- the review commit: signature redaction, replacement lock, job cancellation on replacement and deletion, `processing_stopped`, and this record

## Review

Points, findings and fixes: `cv-processing-t-06-02.md`, section "Final review before merge".

## What was checked locally on the PR 48 head

| Check | Result |
|---|---|
| Core unit tests (Vitest) | 421 passed |
| Core integration (PostgreSQL 16, fresh database) | 154 passed, 1 skipped; includes `cv-processing.int.test.ts` (20) |
| Migration 0015 | up, down, up |
| AI service | ruff, ruff format and mypy clean; pytest 215 passed |
| Root checks | Prettier, RTL lint, synthetic fixture scan, links, secret scan, dependency rules: pass |
| Contracts | Redocly lint valid (6 existing warnings); types regenerated |
| Cross-service | Core API, worker and AI service as separate processes, development scanner stand-in, synthetic fixtures. Arabic text CV `parsed` with name, phone and email masked; EICAR `infected` and deleted; scanned PDF `unreadable` (`scanned_unsupported`); a refused first attempt was retried automatically. No identifier in any log or audit entry; audit chain verified |
| Dependencies | `express` added as a direct dependency of core (already in the tree, MIT); no new Python dependency |

## Checks still outstanding

- The full required CI pipeline on `develop`, including the sign-in and increment journeys and Storybook visual checks.
- **CodeQL** (JavaScript/TypeScript and Python).
- **Secret scanning** with gitleaks as run in CI.
- **SBOM and licence checks** as run in CI.

## Closing this exception

Once billing is restored, rerun the full CI on `develop` with these commits included. Fix anything it finds in a new pull request, and record the results here and in D-18. Until then this code stays private: no `main` change and no public sync.
