# Synchronization log · سجل المزامنة

This log shows which commit of the private working repository each snapshot of the public repository comes from, and what was checked before it was published. The policy is in [REPOSITORY_POLICY.md](REPOSITORY_POLICY.md) §3. The private repository stays authoritative. The log is kept in the private repository and copied to the public copy with each sync, so the public copy carries the log as it stood at that sync.

## Latest published snapshot

| | |
|---|---|
| Public commit (`makanna-mvp-public`, `main` and `develop`) | `e9cf60e` |
| Private source commit (`makanna-mvp`) | `6f57ff1`, private `main` |
| Published | 11 Dec 2026, 07:13 UTC |
| Source evidence | **Verified**: the public commit message names `6f57ff1`, and every file outside the sanitized set matches it |
| Validation | Required CI passed on the private source (19 of 19 check runs successful); sanitizer and confidentiality checks run before publication |

## How to read the source evidence

- **Verified**: the public commit message names the private commit, and a file comparison confirms it. All files match except those the sanitizer changes or leaves out, which are listed in `PUBLIC_COPY.md`.
- **Inferred**: the commit message does not name the private commit hash. The source was identified afterwards from other evidence, which the entry states. Inferred sources are not confirmed historical records.

## Entries (newest first)

### Sync 3: 11 Dec 2026, 07:13 UTC

- **Public commit:** `e9cf60e`.
- **Private source:** `6f57ff1`, private `main` after PR 21; private `develop` was on the same commit. **Verified.**
- **Scope:** the navigation release promoted to `main` (README landing page, documentation index, repository policy, markdown link check), and the Dependabot policy split.
- **Security and confidentiality review:** sanitizer applied; confidentiality checks run. These checks cover the Client name, payment terms, legal analysis, vendor quotes and cost estimates, credentials, and data, which must be synthetic only. There is no record beyond the commit message.
- **Tests and validation:** required CI on the private source passed (19 of 19 check runs successful, confirmed from GitHub check runs on 11 Dec 2026). No CI checks were outstanding.
- **Exclusions:** the files listed in `PUBLIC_COPY.md`, and `.github/dependabot.yml`, because dependency version updates are managed only in the private repository.

### Sync 2: 11 Dec 2026, 06:55 UTC

- **Public commit:** `40fdfa6`.
- **Private source:** `6b6e736`, private `develop` with PR 20 merged; the promotion to `main` was still open as PR 21. **Inferred**, on strong evidence:
  - the commit message names PR 20 by number but not the commit hash;
  - `6b6e736` is that PR's merge commit, made 30 seconds before the sync;
  - every file outside the sanitized set matches it.
- **Scope:** README landing page, documentation index, repository policy, markdown link check.
- **Security and confidentiality review:** sanitizer applied and confidentiality checks run (as for sync 3). There is no record beyond the commit message.
- **Tests and validation:** required CI on the private source passed (16 of 16 check runs successful, confirmed from GitHub check runs on 11 Dec 2026).
- **Exclusions:** the files listed in `PUBLIC_COPY.md`.

### Sync 1: 11 Dec 2026, 06:18 UTC (initial copy)

- **Public commit:** `59b3859`.
- **Private source:** `b250e06`, private `develop`. **Inferred (reconstructed)**:
  - the initial commit message names no source;
  - `b250e06` was the private `develop` head when the copy was made, and the next private commit came eight minutes later;
  - every file outside the sanitized set matches `b250e06`.
- **Scope:** first sanitized single-commit copy of the working repository.
- **Security and confidentiality review:** sanitizer applied and confidentiality checks run (as for sync 3). There is no record beyond the commit message.
- **Tests and validation:** required CI on the inferred source passed (18 of 18 check runs successful, confirmed from GitHub check runs on 11 Dec 2026).
- **Exclusions:** the files listed in `PUBLIC_COPY.md`.

## Held back from the public copy

| Private range | What it contains | Why held | Released when |
|---|---|---|---|
| `6f57ff1..` private `develop` up to the 12 Dec 2026 release | MS-2 and MS-3 (PRs 23 to 62) | PRs 33 to 62 were merged under verification exceptions D-13, D-14, D-18, D-21 and D-26: CI, CodeQL, secret scanning, SBOM and licence checks have not run in GitHub Actions | Released in sync 4 on 12 Dec 2026, on Prof. Mamdouh's explicit authorization to synchronize before CI (D-26, 15:50 UTC). The CI checks are still owed and the sync 4 entry says so |

## Recording a new sync

Each sync adds an entry at the top with:
- the date;
- the public commit and the private source commit (named in the public commit message, so the source is verified);
- the scope;
- the security and confidentiality review;
- the tests and validation, including any CI checks still outstanding;
- the exclusions and anything held back.

It also updates "Latest published snapshot".
