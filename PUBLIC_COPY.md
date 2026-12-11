# About this public copy

This repository is the public copy of the MAKANNA (مكنا) working repository. It is a snapshot taken on 11 Dec 2026 and published as a single initial commit, with no earlier history. Development continues in the working repository, which stays the authoritative source. Where the documents mention `malenezi/makanna-mvp`, they mean that working repository.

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

## Data

All data, fixtures and examples are synthetic. Phone numbers, national IDs and IBANs in tests are reserved or public sample values used to test the log scrubber. Never add real personal or employment data.

## Positioning

MAKANNA is a private initiative. It is not a government entity and implies no government endorsement, partnership or integration.
