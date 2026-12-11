# 14 · Project Status

_Last updated: 11 Dec 2026 (public copy published; F-03 recorded) · Phase 3 approved as working execution baseline with adjustments; **MS-0 authorized** (Prof. Mamdouh, 10 Dec 2026). No external human participation is a dependency; synthetic data throughout. Repository `malenezi/makanna-mvp` created; MS-0 foundation pushed (evidence: `docs/evidence/MS-0/`). **MS-0 approved as working foundation and MS-1 authorized (10 Dec 2026).** Cloud selection deferred until the implementing company is contracted (no provider selected; nothing provisioned). No gate approved by the Client yet._

## 1. Designed

| Item | Document | State |
|---|---|---|
| Product context, scope, conflicts (CF-01…CF-11), open decisions (OD-01…OD-26) | 01 | Working baseline (technical partner); not Client-approved |
| Requirements traceability | 02 | Draft |
| Glossary ar/en | 03 | Draft |
| System architecture, data model, workflows | 04 | Draft for Gate 1 |
| Module catalog | 05 | Draft |
| ADR-001…ADR-021 | 06 | All *Proposed* |
| Personas, journeys, information architecture | 07–09 | Draft, not user-tested |
| Design system: Direction A (logo-derived palette, IBM Plex Sans Arabic), tokens, components, ar/en behaviour | 10 | v0.2; Direction A approved 10 Dec 2026 |
| Screen catalog (52 screens) | 11 | Draft |
| Roadmap summary and task register (143 tasks, each assigned to one milestone) | 12–13 | v0.2 |
| CLAUDE.md | root | Draft |
| Strategic alignment review (strategy docs 00, 02, 03, 04) | 15 | Approved as baseline |
| Open decisions: UX impact, resolution gates, provisional assumptions | 16 | Approved as baseline |
| Experience strategy and end-to-end service design | 17 | Approved as baseline |
| Pipeline lifecycle validation (RFP 8 statuses as baseline) | 18 | Approved as baseline |
| Reviewer operating models and configurable permissions | 19 | Approved as baseline |
| Visual direction | 20 | Direction A approved 10 Dec 2026; logo variants outstanding |
| Implementation plan: milestones MS-0…MS-11 with scope, deliverables, dependencies, acceptance, testing, DoD; decisions calendar; environments; go-live; warranty | 21 | v0.2, approved as execution baseline (adjusted 10 Dec 2026) |
| UX validation plan: simulated personas, AI-assisted review, automated, adversarial and accessibility testing (three rounds) | 22 | v0.2 |
| Cloud recommendation (kept in the working repository) | 23 | v0.3; **selection deferred until contracting** |
| Cloud quote request (kept in the working repository) | 24 | On hold, not sent |
| Interactive prototype canvas: visual direction, landing, vacancy file, review workspace, seeker mobile flow (AR/EN) | Design artifact | Design hypothesis; not user-tested (doc 22) |

## 2. Implemented

MS-1 work so far (see `docs/evidence/MS-1/README.md`): design system `@makanna/ui` with Arabic and English components and Storybook visual and accessibility tests (T-02-04…T-02-08); app shell for the four roles with system states (T-02-09); clickable prototype of six journeys in Arabic and English (T-02-11); validation round R1 (T-02-12, `docs/ux/usability-report.md`); discovery deliverables T-00-02…T-00-10 (In Review); preliminary model benchmark on synthetic data (T-05-12, In Review, `docs/ai/model-benchmark-report.md`). Documentation index: `docs/README.md`.

MS-0 foundation in `malenezi/makanna-mvp` (see `docs/evidence/MS-0/README.md`): pnpm/Turborepo monorepo; Next.js web shell (Arabic default, SSR `lang`/`dir`, Direction A tokens, self-hosted IBM Plex Sans Arabic); NestJS core-api (health, RFC 9457 errors, PII-scrubbed logging, foundation migration with append-only audit); FastAPI ai-service (health, problem details); OpenAPI 3.1 contracts; i18n package (six Arabic plural categories, Hijri/Gregorian dates); local Docker stack definition; guard scripts (RTL lint, synthetic fixture scan, secret scan, module generator); CI, CodeQL, CD skeleton, Dependabot; decision log and warranty-log shell. No cloud infrastructure.

## 3. Tested

MS-0 automated checks pass locally (57 TypeScript tests, 5 Python tests, typecheck, lint, build, boundary, RTL, fixture and secret scans); results in the evidence pack. The database migration runs in CI against PostgreSQL 16 + pgvector. Current counts (11 Dec 2026): `packages/ui` 69 unit and accessibility tests, 80 Storybook visual and axe tests, ai-service 16 tests, web 4 unit tests and 3 end-to-end journeys; all CI jobs green (`docs/evidence/MS-1/README.md` §5). Validation round R1 is complete (simulated and automated, `docs/ux/usability-report.md`); a preliminary model benchmark ran on synthetic data. Simulated validation does not replace real-user evidence (CF-12).

## 4. Outstanding

- **D-01 (closed 10 Dec 2026):** repository `malenezi/makanna-mvp` (private, Prof. Mamdouh's personal GitHub account, approved 10 Dec 2026; organizational transfer can be arranged later if required).
- **D-01 addendum (11 Dec 2026):** public copy `malenezi/makanna-mvp-public` (https://github.com/malenezi/makanna-mvp-public), approved by Prof. Mamdouh. It holds sanitized snapshots, one commit per synchronization with `main` and `develop` on the same commit (initial snapshot `59b3859`), for sharing project progress with partners. The private `makanna-mvp` stays the authoritative development repository; the public copy is not developed directly. Left out of the copy: Client strategy (doc 15), cloud costs and vendor comparison (doc 23), the quote request (doc 24), the legal decision pack, payment milestones, licensing-risk wording, the Client's name and the preferred cloud candidate (listed in its `PUBLIC_COPY.md`). Verified 11 Dec 2026: signed-out access to README and docs, 0 broken relative links, CI green on the copy including the secret scan and CodeQL (0 error-level findings). Publication, sync and dependency policy: `docs/governance/REPOSITORY_POLICY.md`.
- **D-02 (deferred):** cloud selection and provisioning wait for the implementing company (doc 23 §12). Not a blocker.
- **D-11 (pending):** branch protection needs GitHub Pro; interim rule is reviewed PRs with green CI and no force-push.
- Full Gate 1 register in four categories: `docs/governance/DECISION_LOG.md`.
- OD-15 employer roles: provisional baseline accepted by Prof. Mamdouh (10 Dec 2026); Client confirmation at Gate 1.
- **F-03 (open, severity 2, R1):** the EM-06 classification card shows skill lists read-only, while the spec lets the HR officer confirm, edit and set importance. Resolution is tracked to MS-4 in T-07-10 (real screen); details in `docs/ux/usability-report.md`.
- Formal decision at Gate 1 on the deferred contractual deliverables CF-12 (real-user usability testing), CF-13 (expert dataset grading), CF-14 (human UAT): accept, defer with date, or reinstate (doc 21 §11). Not removed.
- Legal opinion requested (non-blocking; needed before production defaults, doc 19 §9).
- Logo variants L-1…L-7 (D-10).

## 5. Current blockers

| Blocker | Blocks | Owner | Needed by |
|---|---|---|---|
| Client approval of the scope document | T-00-09 | Client | Gate 1 |

Cloud selection is deferred, not blocking (portable staging covers MS-2).

No human participants, legal opinion or DPIA block any milestone of this stage.

## 6. MS-1 status (10 Dec 2026)

Evidence pack: `docs/evidence/MS-1/README.md`. Register: doc 13 (statuses and §3 evidence lines updated in the same commit).

| Status | MS-1 tasks |
|---|---|
| Completed | T-02-05, T-02-06, T-02-07, T-02-08, T-02-09, T-02-11, T-02-12 |
| In Review (drafts awaiting partner review) | T-00-02, T-00-03, T-00-04, T-00-05, T-00-06, T-00-07, T-00-08 |
| In Review (needs Client or outward action) | T-00-09 (Client approves scope), T-00-10 (legal questions to be sent) |
| In Review | T-02-04 (all seven states covered or marked n/a by design; `docs/evidence/MS-1/component-states.md`) |
| In Review | T-05-12 (option (a) approved; preliminary results in `docs/ai/model-benchmark-report.md`; cost per match and 7B-class models still open) |

MS-0 items still partial (In Progress): T-01-01, T-01-03, T-01-04, T-01-06, T-01-08, T-01-09, T-02-02, T-02-03, T-02-10, T-02-13.

**Next recommended task:** acceptance of T-02-04's state matrix, then MS-2 (identity, tenancy, portable staging) once MS-1 is closed by Prof. Mamdouh.

## 7. Blueprint consistency review (10 Dec 2026)

| Question | Result | Evidence / gap |
|---|---|---|
| Does the architecture satisfy the RFP? | Yes at blueprint level | Follows RFP §4 baseline (modular monolith + AI service, PostgreSQL/pgvector, Keycloak, Valkey, in-Kingdom). Deviations are explicit ADRs: one Next.js app for four experiences (ADR-003), Drizzle ORM (ADR-006). Needs Gate 1 approval. |
| Are all major requirements mapped to modules? | Yes | Every C1–C10 item, BR-01–08, AI-01–18, N1–N14, SEC-01–06, UX-01–06 has a module in doc 02. |
| Are modules reflected in journeys? | Yes | Each P0 module appears in ≥ 1 journey. M12 audit and M14 ports are cross-cutting by design. |
| Are journeys reflected in the screen catalog? | Yes | Doc 11 §6 maps all 20 journeys to screens; every screen ID is defined (automated check). |
| Does the design system support Arabic and English? | Yes, provisionally | SSR direction, logical CSS, bidi isolation, plurals, Hijri option, AUI copy rules. Palette and typeface await OD-09. |
| Are screen specs implementable? | Mostly | Offer fields (EM-10/SK-09) and indicator definitions wait for A1 (OD-03, OD-04). |
| Are tasks granular enough? | Yes | 143 tasks (Phase 3), each scoped to one Claude Code session with acceptance criteria. Every requirement in doc 02 is referenced by ≥ 1 task (automated check). |
| Are dependencies and acceptance criteria clear? | Yes | Every task lists dependencies and testable acceptance. Blocked tasks name their blocker. |
| Can a new session work from CLAUDE.md alone? | Yes for orientation | CLAUDE.md states rules, stack, conventions, sources and task-selection procedure, and points to the detailed docs. |
| Diagrams | All 15 Mermaid diagrams parse (checked with mermaid 11). |

Known limits of this review: the four older screen inventories and the sibling strategy documents (00, 02, 03, 04) were not read. Only the RFP v2 and the technical/product reference were used, as instructed. No user research has been done, so the personas are hypotheses.

## 8. Phase 2 consistency review (10 Dec 2026)

| Check | Result |
|---|---|
| Strategy findings conflict with RFP? | No overrides. Strategy-only items labelled `[PROPOSED]` or out of MVP (doc 15 §3) |
| Every OD classified with a gate and provisional assumption? | Yes, OD-01…OD-26 (doc 16) |
| Lifecycle validated against all journeys? | 15 scenarios walked (doc 18 §6); two gaps raised as OD-25, OD-26 |
| Reviewer models configurable without redesign? | Yes: same workspace, scope and labels by setting (doc 19 §6); permission matrix and RLS task T-06-14 |
| AI provider / taxonomy named in non-admin UI? | No (doc 17 §8; prototype shows only "automated match reviewed by a specialist") |
| Screens referenced in docs 17–19 exist in doc 11? | Yes (automated check) |
| New tasks reference defined requirements, screens and dependencies? | Yes (automated check) |
| Arabic copy rules in prototype | Masdar buttons, imperative hints, no «تم + مصدر», «تعذّر» for errors, Latin digits |
| Phase 1 gap found and fixed | RFP features X2–X12 (environments, monitoring, tests, load, pen test, AI evaluation, UAT, go-live, handover, reporting, warranty) were missing from doc 02. Added, and mapped to tasks; new tasks T-11-13 (UAT and go-live) and T-11-14 (reporting and warranty) |
| Not yet validated | No usability tests; strategy documents read selectively (doc 15 §1); visual direction not approved |

## 9. Phase 3 consistency review (10 Dec 2026)

| Check | Result |
|---|---|
| Every task assigned to exactly one milestone | Yes, 143 of 143 (automated) |
| Any task depends on a task in a later milestone | No (automated) |
| Every requirement (doc 02, including X1–X12) covered by ≥ 1 task | Yes (automated) |
| Every screen, journey and OD reference defined | Yes (automated) |
| RFP gates and their evidence preserved | Gate 1 wk 5 (MS-1), Gate 2 wk 13 (MS-4), Gate 3 wk 37 (MS-10) |
| RFP delivery phases 1–8 and three increments mapped | Yes (doc 21 §2) |
| Staging available for week-11 journeys and Gate 2 cost measurement | Yes, staging in MS-2 by week 8 (was MS-7 in v0.1, corrected) |
| Decisions resolved before affected modules | Calendar in doc 21 §4; fallback rule: all options as configuration, none enabled |
| OD-25, OD-26 kept open with implications | Yes (doc 18 §9); no behaviour built until decided |
| UX validation before production readiness | Three simulated and automated rounds (doc 22 v0.2); no human dependency; R3 targets are MS-9 acceptance criteria |
| Known schedule risk | Gate 1 hosting decision relies on a preliminary benchmark (doc 21 R-03) |
| Diagrams parse | 20 of 20 |
