# Repository policy · سياسة المستودعات

Status: v1.2, 12 Dec 2026 (section 6 added, D-24). Records the two-repository arrangement approved by Prof. Mamdouh Alenezi on 11 Dec 2026 (decision D-01 and its addendum in the [decision log](DECISION_LOG.md)) and the synchronization policy he set the same day (D-15, section 3).

## 1. Two repositories, two roles

| Repository | Visibility | Role |
|---|---|---|
| `malenezi/makanna-mvp` | Private | **Authoritative working repository.** All development, reviews, CI, decisions and evidence happen here. |
| [`malenezi/makanna-mvp-public`](https://github.com/malenezi/makanna-mvp-public) | Public | **Shareable progress reference** for colleagues and partners. A sanitized snapshot of the working repository; it is not developed directly. |

If the two differ, the private repository is correct.

## 2. What the public copy leaves out

Commercial, contractual and legal material, the Client's name and the preferred cloud candidate. The exact list, and the reason for each item, is in `PUBLIC_COPY.md` at the root of the public copy. Technical substance is kept in full: architecture, code, tests, CI, design system, evidence, task register and status.

## 3. Synchronization policy

Set by Prof. Mamdouh Alenezi on 11 Dec 2026 (D-15).

### 3.1 When to synchronize

1. **Default interval.** Synchronize the public copy when a meaningful development milestone is complete, and at least every two weeks during active development.
2. **No commit-by-commit synchronization.** Individual commits and routine pull request merges stay in the private repository until they form a coherent, validated milestone or release.
3. **Security fixes.** A critical security fix may be synchronized outside the normal schedule, once it is reviewed, validated and sanitized.

### 3.2 Before every synchronization

1. Confirm the changes are merged into the authoritative private branch.
2. Complete the available automated and local tests.
3. Run the confidentiality, secrets and sensitive-data scans.
4. Review the documentation for internal information, unresolved decisions presented as settled, credentials, commercial details, and misleading claims about readiness.
5. Update the public README and progress documentation where necessary.
6. Record the source commit, synchronization date, scope, security and confidentiality review, validation status (including any outstanding CI checks) and exclusions in the [synchronization log](SYNC_LOG.md).

### 3.3 CI exceptions

- A local verification result is never described as CI-verified.
- Where CI is unavailable, the exception and the checks still outstanding are documented, and the synchronization log says so.
- Changes that introduce unresolved material security or confidentiality risks are not published.
- Code merged under an open verification exception (D-13, D-14) is not synchronized until the outstanding CI, CodeQL, secret scanning, SBOM and licence checks have passed, or until Prof. Mamdouh explicitly authorizes its release after a documented risk review.
- No sync happens automatically, for example after a merge; each one waits for an explicit release decision and the required validation.

### 3.4 How a synchronization is made

1. The snapshot is taken from private `main`. When Prof. Mamdouh asks for a sync before a `develop` → `main` promotion is merged, it is taken from the validated `develop`, and the promotion pull request is named in the commit message.
2. The sanitizer (kept with the project files, outside both repositories) is applied. The confidentiality checks are then re-run: no Client name, no payment terms, legal analysis, vendor quotes or cost estimates, no credentials, and only synthetic data.
3. The snapshot is added to the public copy as **one new commit** on `main`, and `develop` is moved to the same commit. The commit message names the private source commit. History is never rewritten and nothing is force-pushed.
4. After each sync, links and the README are checked from a signed-out session, and the synchronization log is updated in the private repository. The log is copied to the public copy with the next sync.

### 3.5 Purpose of the public copy

The public copy helps colleagues and partners understand the product, navigate its resources, follow progress and review the technical direction. It is not a mirror of every internal development activity.

## 4. Dependencies and security alerts

| Concern | Private repository | Public copy |
|---|---|---|
| Dependency version updates | **Managed here.** Dependabot version-update configuration (`.github/dependabot.yml`) is active; updates go through pull requests with green CI | **Off.** The configuration file is left out of the copy (approved by Prof. Mamdouh on 11 Dec 2026), so no version-bump pull requests are opened; updates arrive with the next sync |
| Security alerts (Dependabot alerts, secret scanning, CodeQL in CI) | On | **On.** Alerts stay enabled in the repository settings and are never dismissed without assessment |

- An alert raised on either repository is assessed in the private repository, fixed there, and published to the public copy in an early sync if the public code is affected.
- Any version-bump pull request that still appears on the public copy is closed with a note pointing to this policy.
- Vulnerabilities are reported privately ([SECURITY.md](../../SECURITY.md)), never in a public issue.

## 5. Data and attribution

All data in both repositories is synthetic; real personal or employment data is never committed. Prof. Mamdouh Alenezi is named as approver of project decisions; this attribution is intentional and is kept in the public copy.

## 6. When CI runs (D-24)

Approved by Prof. Mamdouh on 12 Dec 2026 to stop paying twice for the same validation. Before this change, every push to a branch with an open pull request started two full runs of CI and CodeQL, one for the push and one for the pull request (about a third of all runs from 1 to 11 December).

| Trigger | What runs | Why |
|---|---|---|
| Pull request to any base branch (opened, new commits, reopened) | Full CI and CodeQL on the pull request's merge result | Every pull request gets the complete required validation before it is merged, including stacked pull requests whose base is another feature branch |
| Push to `main` or `develop` | Full CI and CodeQL on the resulting commit | Merges (including fast-forwards) and any direct change to a protected branch are validated on the exact commit the branch now holds |
| Manual (`workflow_dispatch`, "Run workflow") | Full CI or CodeQL on the chosen branch | A feature branch without a pull request can still be checked on demand |
| Weekly schedule (CodeQL) | CodeQL on the default branch | Picks up new queries for unchanged code |

- Every trigger runs the same jobs; no required job is skipped by a condition. The only event-specific step is the dependency review, which needs a pull request to compare against and is advisory.
- A push to a feature branch without a pull request no longer starts CI by itself. Merging into `develop` or `main` still needs a pull request with green CI (CLAUDE.md §11), so no code reaches a protected branch unvalidated.
- A pull request whose head conflicts with its base gets no merge result, so GitHub does not run it; resolve the conflict to run CI.
- The benchmark workflow keeps its own path-filtered trigger.
