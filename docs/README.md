# MAKANNA documentation index · فهرس الوثائق

This index lists every document with a one-line description and its state. New readers should start with a [reading path](../README.md#reading-paths) in the main README.

**How the documents fit together.** Docs 01–14 are the product and technical blueprint. Docs 15–20 are the experience design (Phase 2). Docs 21–24 are the delivery plan. The folders below hold the discovery deliverables of milestone MS-1, the evidence packs and the governance records. "Approved" means approved by the technical partner as a working baseline; nothing is Client-approved yet. "In Review" means a deliverable awaits acceptance.

## Contents

- [Start here](#start-here)
- [Product](#product)
- [Experience and design](#experience-and-design)
- [Architecture and engineering](#architecture-and-engineering)
- [AI](#ai)
- [Security and privacy](#security-and-privacy)
- [Delivery and progress](#delivery-and-progress)
- [Evidence](#evidence)
- [Governance and decisions](#governance-and-decisions)
- [Conventions](#conventions)

## Start here

| Document | Why read it |
|---|---|
| [Project README](../README.md) | What MAKANNA is, what is built, reading paths |
| [14 · Project status](14_PROJECT_STATUS.md) | Designed, built, tested, outstanding; current milestone |
| [01 · Product context](01_PRODUCT_CONTEXT.md) | Vision, problem, roles, scope, open decisions and source conflicts |
| [03 · Glossary](03_PRODUCT_GLOSSARY.md) | Arabic, English and code terms used everywhere |

## Product

| Document | Description | State |
|---|---|---|
| [01 · Product context](01_PRODUCT_CONTEXT.md) | Vision, problem, users, value, objectives, scope, workflows, open decisions (OD-xx), conflicts (CF-xx) | Working baseline |
| [02 · Requirements traceability](02_REQUIREMENTS_TRACEABILITY.md) | Every requirement mapped to module, screen, API, entity and test | Draft |
| [03 · Glossary](03_PRODUCT_GLOSSARY.md) | Fixed Arabic and English terms and code names | Draft |
| [MVP scope document](requirements/scope.md) | In and out of scope, pilot rules, thresholds; for Client approval | In Review |
| [User stories](requirements/user-stories.md) | Stories with acceptance criteria, one section per journey | In Review |
| [Taxonomy assessment](product/taxonomy-assessment.md) | Candidate occupation and skill taxonomies, with a recommendation | In Review |
| [Analytics event plan](product/analytics-events.md) | Product analytics with no personal data | In Review |

## Experience and design

| Document | Description | State |
|---|---|---|
| [07 · Personas](07_USER_PERSONAS.md) | Personas derived from the four roles | Draft |
| [08 · User journeys](08_USER_JOURNEYS.md) | Journeys for each role, linked to screens | Draft |
| [09 · Information architecture](09_INFORMATION_ARCHITECTURE.md) | Navigation and access per role | Draft |
| [10 · Design system](10_DESIGN_SYSTEM.md) | Tokens, components, Arabic and RTL rules, microcopy | Approved (Direction A) |
| [11 · Screen catalog](11_SCREEN_CATALOG.md) | 52 screens with purpose, components and states | Draft |
| [15 · Strategic alignment](15_STRATEGIC_ALIGNMENT.md) | How the wider strategy shapes the product · *summary note only in the public copy* | Approved as baseline |
| [16 · Open decisions: UX impact](16_OPEN_DECISIONS_UX_IMPACT.md) | What each open decision changes, and the provisional value used meanwhile | Approved as baseline |
| [17 · Experience strategy](17_EXPERIENCE_STRATEGY.md) | Service blueprint and explanation system | Approved as baseline |
| [18 · Pipeline lifecycle](18_PIPELINE_LIFECYCLE_VALIDATION.md) | The eight pipeline statuses, transitions and reason codes | Approved as baseline |
| [19 · Reviewer operating models](19_REVIEWER_OPERATING_MODELS.md) | Who reviews, and the configurable permission matrix | Approved as baseline |
| [20 · Visual direction](20_VISUAL_DIRECTION.md) | Logo-derived Direction A (approved) and the alternative kept for the record | Approved |
| [22 · UX validation plan](22_USABILITY_TESTING_PLAN.md) | Simulated, automated and accessibility validation rounds | v0.2 |
| [Usability report, round R1](ux/usability-report.md) | Findings from the first validation round | Completed |

## Architecture and engineering

| Document | Description | State |
|---|---|---|
| [04 · System architecture](04_SYSTEM_ARCHITECTURE.md) | Context, containers, components, APIs, data model, workflows, deployment (with diagrams) | Draft for Gate 1 |
| [05 · Module catalog](05_MODULE_CATALOG.md) | Modules M01–M14 and A01–A08, responsibilities and boundaries | Draft |
| [06 · Architecture decisions](06_ARCHITECTURE_DECISIONS.md) | ADR-001…ADR-021 | Proposed, decided at Gate 1 |
| [Engineering rules](../CLAUDE.md) | Product rules, conventions, Arabic and RTL rules, testing expectations | Working baseline |

## AI

| Document | Description | State |
|---|---|---|
| [AI evaluation plan](ai/evaluation-plan.md) | Metrics, datasets, grading and release gates | In Review |
| [Annotation guidelines](ai/annotation-guidelines.md) | Grading rubric for the reference dataset | In Review |
| [Model benchmark plan](ai/model-benchmark-plan.md) | Candidate models, metrics, sizing and cost method | In Review |
| [Model benchmark report](ai/model-benchmark-report.md) | Preliminary results on synthetic data, limitations, reproducibility | In Review |

## Security and privacy

| Document | Description | State |
|---|---|---|
| [Threat model](security/threat-model.md) | STRIDE per container and trust boundary | In Review |
| [ASVS L2 mapping](security/ASVS_L2_MAPPING.md) | OWASP ASVS 4.0.3 Level 2 areas mapped to controls, tests and owning tasks | Draft v0.1 |
| [Data-flow and residency map](security/data-flow-residency.md) | Where every store, process and transfer sits | In Review |
| [Privacy pack](privacy/README.md) | Overview of the privacy deliverables below | In Review |
| [Record of processing activities](privacy/ropa.md) | Purposes, legal-basis placeholders, retention | In Review |
| [DPIA technical input](privacy/dpia-technical-input.md) | Risks and controls for the impact assessment | In Review |
| [Breach response](privacy/breach-response.md) | Personal-data breach procedure | In Review |
| [Consent texts](privacy/consent-texts.md) | Versioned Arabic and English consent wording | In Review |

## Delivery and progress

| Document | Description | State |
|---|---|---|
| [12 · Roadmap summary](12_IMPLEMENTATION_ROADMAP.md) | Workstreams, definition of done, testing strategy; milestone detail is in doc 21 | v0.2 |
| [13 · Task register](13_IMPLEMENTATION_TASK_REGISTER.md) | All tasks with dependencies, acceptance and status | Living record |
| [14 · Project status](14_PROJECT_STATUS.md) | Current state and next steps | Living record |
| [21 · Implementation plan](21_IMPLEMENTATION_PLAN.md) | Milestones MS-0…MS-11, decision calendar, environments, risks | Approved |
| [23 · Cloud recommendation](23_CLOUD_RECOMMENDATION.md) | Hosting validation; selection deferred until contracting · *summary note only in the public copy* | Deferred |
| [24 · Cloud quote request](24_CLOUD_QUOTE_REQUEST.md) | Request template · *summary note only in the public copy* | On hold |

## Evidence

| Document | Description |
|---|---|
| [MS-0 evidence pack](evidence/MS-0/README.md) | Foundation checks of 10 Dec 2026 (historical snapshot, with raw logs) |
| [MS-1 evidence pack](evidence/MS-1/README.md) | MS-1 acceptance criteria, task status, test results, pending decisions |
| [Component state coverage](evidence/MS-1/component-states.md) | State matrix of the basic components |
| [MS-2 and MS-3 execution plan](evidence/MS-2/execution-plan.md) | Authorized plan, conditions, 13 acceptance criteria, three increments |
| [MS-2 and MS-3 evidence pack](evidence/MS-2/README.md) | Traceability from requirement to code and tests, per increment |
| [MS-3 evidence pack](evidence/MS-3/README.md) | Increment 3 design, AI tasks traceability, CV erasure policy (proposed) |
| [Verification exception D-13](evidence/MS-3/ci-verification-exception-2026-12-11.md) | **Open**: PRs 33–44 merged to `develop` on local checks only; CI still required |
| [Verification exception D-14](evidence/MS-3/ci-verification-exception-2026-12-11-b.md) | **Open**: PRs 45–46 merged to `develop` on local checks only; CI still required |
| [R1 evidence](evidence/ux/R1/README.md) | Rubric, persona walkthroughs, automated checks and screen captures |
| [Discovery review package](reviews/discovery-review-package.md) | Review guide for discovery deliverables T-00-02…T-00-10 |

## Governance and decisions

| Document | Description |
|---|---|
| [Decision log](governance/DECISION_LOG.md) | Open decisions, delivery decisions, scope deviations and the Gate 1 register in four categories |
| [Gate 1 decision register](governance/GATE1_DECISION_REGISTER.md) | Each Gate 1 decision with options, consequences and a recommendation |
| [Decision-resolution pack](decisions/pack.md) | Options and implications for the Gate D decisions · *summary note only in the public copy* |
| [Repository policy](governance/REPOSITORY_POLICY.md) | Which repository is authoritative, publication and synchronization, dependencies and security alerts |
| [Synchronization log](governance/SYNC_LOG.md) | Which private commit each public snapshot represents, its scope and validation; what is held back and why |
| [Warranty log](governance/WARRANTY_LOG.md) | Defect log for the warranty period (empty until go-live) |

## Conventions

- **Numbered documents** (01–24) are the blueprint. Each starts with a status line; the number never changes.
- **IDs** are stable across documents: requirements (e.g. AI-02), open decisions (OD-xx), conflicts (CF-xx), tasks (T-xx-yy), screens (e.g. RV-03), findings (F-xx).
- **Superseded content stays** for the record and is labelled in place, for example doc 12 §2 (superseded in detail by doc 21) and Direction B in doc 20.
- **Languages.** Documents are in English with fixed Arabic terms from the [glossary](03_PRODUCT_GLOSSARY.md); interface copy follows the Arabic rules in [doc 10](10_DESIGN_SYSTEM.md).
