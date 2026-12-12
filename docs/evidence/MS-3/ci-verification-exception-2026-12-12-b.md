# Temporary verification exception: PRs 59 to 62, promotion to `main` and public sync 4 without CI (12 Dec 2026)

**Status: open. Required CI and CodeQL have not run on this code.** This is a fifth, separate temporary exception, recorded as D-26. It is not a successful CI run, and local results do not replace CI. D-13 (PRs 33 to 44), D-14 (PRs 45 and 46), D-18 (PR 48) and D-21 (PRs 49 to 57) stay open alongside it.

## Why CI is unavailable

GitHub Actions still refuses every job on this repository for an account billing reason: "(GitHub Actions billing refusal; exact message withheld in the public copy)" The latest refusals were on PR 59 (`ccf269c`), PR 61 (`47da47c`) and PR 62 (`b842227`) between 15:26 and 15:46 UTC on 12 Dec, before any step ran. No spending was authorized and none was made.

## Authority and scope

On 12 Dec 2026 at 15:50 UTC Prof. Mamdouh wrote in the project chat: "I authorize you to proceed through the remaining merges, promotion to `main`, and synchronization to the public repository without waiting for another approval", with the sequence: review and merge PRs 60, 59, 61 and 62 into `develop`; run every available local check; promote PR 58 to `main`; run the confidentiality, secret and sensitive-information scans; synchronize `makanna-mvp-public` and record it in the synchronization log. The message also states: "GitHub Actions and CodeQL remain blocked by billing. Record this limitation explicitly and maintain the applicable CI exceptions" and "Do not describe local checks as CI-verified."

This authorization replaces, for this release only, the condition in D-13, D-14, D-18 and D-21 that nothing reaches `main` or the public copy before CI passes. It does not close any of those exceptions: the checks they require are still owed.

## Pull requests and commits covered

| PR | Branch | Content | Merged as |
|---|---|---|---|
| 60 | `ci/dedupe-triggers` | One CI run per commit (D-24) | `develop` fast-forwarded to `3880d94` |
| 59 | `docs/ms3-status-d21` | Status records for D-21 to D-23, acceptance matrix, closure report draft | `develop` merged into the branch (`bc7b61c`), then fast-forward |
| 61 | `feature/T-11-06-portable-staging` | Portable staging, signed CD, rollback, OpenTofu (T-11-06, T-11-07) | `develop` merged into the branch (`a457d1f`, doc 14 conflict resolved: criteria rows from PR 59, A-12 row from PR 61), then fast-forward |
| 62 | `feature/T-06-01-ranked-list-admin` | Admin read-only ranked list and employer matching status (D-25) | `develop` merged into the branch (`4fe5710`, conflicts resolved: D-24 and D-25 rows both kept in order; A-13 row from PR 62), then fast-forward |
| this record | `docs/ms2-ms3-closure` | Final validation evidence, D-26, acceptance matrices, closure report | fast-forward |
| 58 | `develop` → `main` | Promotion of the release | `main` fast-forwarded to the `develop` release commit |

No rebase, no force-push; every branch is kept.

## What was checked locally

Every result is a local run in the build container on the integrated state (`4fe5710`; the closure commit adds documents and evidence files only). Details and commands: `docs/evidence/closure/final-validation-2026-12-12.md`.

## Checks still outstanding

- The full required CI pipeline (`ci.yml`: Node, Storybook, Python, integration, Keycloak journeys, IaC, security) on the final `develop` and `main` commits.
- CodeQL (`codeql.yml`) for JavaScript/TypeScript and Python. It cannot run in the build container.
- The GitHub-hosted secret scan action, the syft-based SBOM action and dependency review.
- `cd.yml` on `main` (criterion A-12): signing, deploy, journeys and rollback on a GitHub runner.

## Closing this exception

When Actions runs again: run CI and CodeQL on `develop` and `main`, fix any failure through a pull request, and record the run identifiers here and in D-13, D-14, D-18, D-21 and D-26. If a check fails on code already published, the fix goes through the normal path and the next sync; a critical security fix may be synced early under REPOSITORY_POLICY §3.
