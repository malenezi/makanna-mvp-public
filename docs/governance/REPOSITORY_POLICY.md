# Repository policy · سياسة المستودعات

Status: v1.0, 11 Dec 2026. Records the two-repository arrangement approved by Prof. Mamdouh Alenezi on 11 Dec 2026 (decision D-01 and its addendum in the [decision log](DECISION_LOG.md)).

## 1. Two repositories, two roles

| Repository | Visibility | Role |
|---|---|---|
| `malenezi/makanna-mvp` | Private | **Authoritative working repository.** All development, reviews, CI, decisions and evidence happen here. |
| [`malenezi/makanna-mvp-public`](https://github.com/malenezi/makanna-mvp-public) | Public | **Shareable progress reference** for colleagues and partners. A sanitized snapshot of the working repository; it is not developed directly. |

If the two differ, the private repository is correct.

## 2. What the public copy leaves out

Commercial, contractual and legal material, the Client's name and the preferred cloud candidate. The exact list, and the reason for each item, is in `PUBLIC_COPY.md` at the root of the public copy. Technical substance is kept in full: architecture, code, tests, CI, design system, evidence, task register and status.

## 3. Publication and synchronization

1. Changes are made, reviewed and merged in the private repository first, through pull requests with green CI. `main` changes only through a reviewed `develop` → `main` pull request.
2. A sync is published from the private `main` after an approved milestone step, or when Prof. Mamdouh asks for one. When he asks for a sync before a `develop` → `main` promotion is merged, the sync is taken from the validated `develop` and the promotion pull request is named in the commit message.
3. Each sync takes a snapshot of private `main`, applies the sanitizer (kept with the project files, outside both repositories), and re-runs the confidentiality checks: no Client name, no payment terms, legal analysis, vendor quotes or cost estimates, no credentials, and only synthetic data.
4. The snapshot is added to the public copy as **one new commit** on `main`, and `develop` is moved to the same commit. History is never rewritten and nothing is force-pushed.
5. After each sync, links and the README are checked from a signed-out session.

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
