# About this public copy

This repository is the public copy of the MAKANNA (مكنا) working repository. It holds sanitized snapshots only, one commit per synchronization, with no development history. Development continues in the private working repository, which stays the authoritative source. Where the documents mention `malenezi/makanna-mvp`, they mean that working repository. How and when the copy is updated: [repository policy](docs/governance/REPOSITORY_POLICY.md).

The technical substance is kept in full: architecture, module boundaries, contracts, code, tests, CI, design system, evidence packs, the task register and project status.

## What is left out, and why

These four documents are replaced by short notes:

| Document                          | Reason                                                      |
| --------------------------------- | ----------------------------------------------------------- |
| `docs/15_STRATEGIC_ALIGNMENT.md`  | The Client's internal strategy material                     |
| `docs/23_CLOUD_RECOMMENDATION.md` | Commercial cost estimates and vendor comparisons            |
| `docs/24_CLOUD_QUOTE_REQUEST.md`  | A vendor quote request                                      |
| `docs/decisions/pack.md`          | Legal analysis and the questions prepared for legal counsel |

These passages are edited in place:

| Change                                                                                                                                  | Where                                         | Reason                                       |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------- |
| The Client's name is replaced by a neutral description ("prospective implementation partner", "implementation partner" or "the Client") | `CLAUDE.md`, docs 01, 03, 10, 20, scope, RoPA | The Client is not named publicly             |
| The payment-milestone column is removed                                                                                                 | `docs/21_IMPLEMENTATION_PLAN.md`              | Contractual payment terms                    |
| Licensing-risk wording is neutralised                                                                                                   | docs 16 and 19, DPIA input, threat model      | Legal analysis                               |
| Citations of the Client's strategy documents read "pilot guidance"                                                                      | Several docs                                  | Internal strategy                            |
| The preferred cloud candidate is not named, and doc 23 and 24 rows in the status table point to this note                               | `CLAUDE.md`, docs 14 and 21, decision log     | Commercial position while quotes are pending |
| The security policy is rewritten for a public repository                                                                                | `SECURITY.md`                                 | Reporting route                              |
| GitHub's verbatim billing refusal message is replaced by a short description                                                            | CI exception records, increment 2 review      | Account details of the repository owner      |

## Data

All data, fixtures and examples are synthetic. Phone numbers, national IDs and IBANs in tests are reserved or public sample values used to test the log scrubber. Never add real personal or employment data.

## Maintenance

The delivery workflow (`.github/workflows/cd.yml`) deploys, signs and rolls back releases of the working repository; in this copy it is kept for reference and starts only by hand, never on push. Dependency versions are managed only in the working repository and arrive here with the next snapshot. The Dependabot version-update configuration (`.github/dependabot.yml`) is therefore left out of this copy. Security alerts are never dismissed: they are assessed and fixed in the working repository and published here when this code is affected. Report vulnerabilities privately ([SECURITY.md](SECURITY.md)).

## Positioning

MAKANNA is a private initiative. It is not a government entity and implies no government endorsement, partnership or integration.

## Snapshots

| Date        | Commit      | Content                                                                                                                                                                |
| ----------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11 Dec 2026 | `59b3859`   | Initial public copy                                                                                                                                                    |
| 11 Dec 2026 | `40fdfa6`   | Landing-page README, documentation index, repository policy, link check                                                                                                |
| 11 Dec 2026 | `e9cf60e`   | Private `main` after the navigation release; Dependabot version updates left out of the copy                                                                           |
| 12 Dec 2026 | this commit | MS-2 and MS-3 release from private `main` `4cf2834`: implemented with local evidence only; CI and CodeQL not yet run; not accepted (see `docs/governance/SYNC_LOG.md`) |
