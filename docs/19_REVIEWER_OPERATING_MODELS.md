# 19 · Reviewer Operating Models and Configurable Permissions

Status: Phase 2 draft v0.1, 10 Dec 2026. Decision owners: Client (قر-25 reviewer placement, قر-6 operating model), after legal opinion (pilot guidance). **Neither model is assumed approved.** This document designs the experience so that either, or both, can run by configuration.

## 1. Principle

The reviewer is a **permission that is assigned**, not an account type (strategy §151.3). The permission can be held by:
- a **platform specialist** (مختص المنصة), employed or contracted by the platform operator; or
- an **establishment specialist** (مختص المنشأة), a user of an establishment who is authorized by that establishment's delegate and approved by an admin.

What does not change in any model: review is mandatory before any employer visibility (BR-01), no automatic rejection (BR-02), overrides preserved (BR-04), every decision audited (BR-08), and the employer owns the hiring decision.

## 2. Operating models mapped to configuration

| Model (pilot guidance) | Who holds reviewer permission | Candidate pool scope ⟨OD-22⟩ | Who invites seekers ⟨OD-21⟩ | Configuration |
|---|---|---|---|---|
| **P** Platform review (pilot recommendation in 00 §148, subject to licensing) | Platform specialists, assigned by job family | Platform-wide pool, with consent | Platform (and establishments, optional) | `review_mode = platform`, `pool_scope = platform` |
| **A** Technology provider to the establishment | The establishment's own specialists | Establishment's own candidates (invited by it) | Establishment | `review_mode = establishment`, `pool_scope = tenant` |
| **H** Hybrid (per establishment or per job family) | Platform for some families or tenants, establishment for others | Per tenant setting | Both | `review_mode` set per (tenant, job family) |
| B / C (direct licence, licensed partner) | As P, with the licensed entity's specialists | As P | As P | Same as P; affiliation label changes |
| D (approved advertising platform) | Not designed; would require public vacancy posting (OD-10) | — | — | Out of MVP |

Settings live at three levels, most specific wins: **platform default → establishment → job family within establishment**. Only admins change them; each change is audited with a reason and takes effect for vacancies published after the change (in-flight reviews keep their assignment).

## 3. Permission matrix (configurable cells marked ⚙)

Roles: SK seeker · DL establishment delegate · HR HR officer · ES establishment specialist (reviewer permission, model A/H only) · PS platform specialist (reviewer permission, model P/H) · AD admin.

| Capability | SK | DL | HR | ES | PS | AD |
|---|---|---|---|---|---|---|
| Manage own profile and consents | ✓ | | | | | |
| Manage establishment profile and users | | ✓ | | | | ✓ (activation) |
| Create, classify, publish vacancies | | ✓ | ✓ (assigned) | | | |
| Grant reviewer permission to an establishment user | | ✓ nominate | | | | ✓ approve ⚙ |
| See ranked list (pre-approval) | | | | ✓ own tenant | ✓ assigned families | ✓ |
| See candidate identity before approval | | | | ⚙ ⟨OD-19⟩ | ⚙ ⟨OD-19⟩ | ✓ (audited) |
| Approve, reorder, exclude, add from pool | | | | ✓ own tenant, own pool ⚙ | ✓ | |
| Publish shortlist | | | | ✓ | ✓ | |
| Review a vacancy they created | | | | ✗ ⚙ (separation of duties, default off) | n/a | |
| See approved shortlist | | ✓ | ✓ (assigned) | ✓ | ✓ | ✓ |
| Schedule interview, record outcome, offer, joining | | ✓ | ✓ | | | |
| Resolve joining dispute | | | | ⚙ | ✓ | ✓ |
| Reassign review | | | | | | ✓ |
| Change operating-model settings | | | | | | ✓ (reason, four-eyes ⚙) |

## 4. Separation and safeguards

| Safeguard | Rule | Applies to |
|---|---|---|
| Tenant isolation | An establishment specialist can never see another establishment's vacancies, candidates or pool. Enforced by row-level security, not UI only | ES |
| Self-review | By default an ES cannot approve a list for a vacancy they created; configurable per tenant because small establishments may have one person | ES |
| Conflict declaration | PS declares conflicts with establishments; assignment skips them | PS |
| Dispute resolution under model A | A joining dispute in an establishment under model A goes to a **platform specialist or admin**, not to the establishment's own specialist ⚙ | ES/PS |
| Visibility of who approved | Employer sees "اعتمدها المختص {اسم}، {مختص المنصة / مختص المنشأة}، {تاريخ}" | All models |
| Employer screens never show review actions | Unless the user holds the ES permission, in which case review is a separate area ("المراجعة") with its own header, not mixed into vacancy screens | DL, HR |
| Audit | Every review action records actor, affiliation (platform/establishment), model in force, and configuration version | All |

## 5. Accountability split

| Responsibility | Model P | Model A |
|---|---|---|
| Quality of the shortlist (fit, fairness of exclusions) | Platform specialist, under platform review policy and SLA | Establishment specialist, under the establishment's policy; platform provides tools, guidance and audit |
| Hiring decision | Establishment | Establishment |
| Data controller for the pool | Platform ⟨DPIA⟩ | Establishment for its own candidates, platform as processor ⟨DPIA, OD-22⟩ |
| Review service level | Platform publishes SLA ⟨OD-23⟩ | Establishment's own; platform shows elapsed time only |
| Explaining the match to the seeker | Platform | Platform (templates), on the establishment's behalf |

This table is a design input for the legal opinion, not a legal conclusion.

## 6. Experience by model

### 6.1 Reviewer workspace

The workspace (RV-01…RV-06) is **identical** across models. Differences are scope and labels only:

| Element | Platform specialist | Establishment specialist |
|---|---|---|
| Header | «المراجعة: {الأسر المسندة}» | «المراجعة: {اسم المنشأة}» |
| Queue scope | Assigned job families across establishments | Own establishment's vacancies |
| Add from pool (RV-04) | Platform pool (consented) | Own establishment's candidates ⟨OD-22⟩ |
| SLA timer | Shown against published SLA | Elapsed time only, unless the establishment sets a target |
| Navigation | Reviewer app only | Establishment app with an extra «المراجعة» area |

### 6.2 Employer (vacancy file)

| Element | Model P | Model A |
|---|---|---|
| After publishing a vacancy | «أُرسلت الوظيفة إلى مختص المنصة. القائمة عادةً خلال {n} أيام عمل ⟨OD-23⟩.» | «أُرسلت الوظيفة إلى مختص منشأتك: {اسم}.» |
| Shortlist "approved by" line | Platform specialist name and label | Establishment specialist name and label |
| Settings | None | Delegate nominates specialists (EM-12) |

### 6.3 Seeker

| Element | Model P | Model A |
|---|---|---|
| Invitation | «دعتك منصة مكنا» | «دعتك منشأة {اسم}» |
| Consent text | Sharing with establishments whose vacancies match, after specialist review | Sharing with the inviting establishment; optional consent for other establishments ⚙ |
| Nomination detail | "راجع ترشيحك مختص" | Same wording |

### 6.4 Admin

AD-04 (review assignment) gains an **operating model** panel: platform default, per-establishment override, per-family override, with a preview of who will review the next vacancy for any (establishment, family) pair. Changes require a reason.

## 7. Assignment by job family (model P)

- Each priority job family has at least one assigned platform specialist (02 §92 participation criterion) and a backup.
- New vacancy → assigned to the specialist with the fewest open lists in that family (round-robin fallback); admin can reassign.
- SLA timer starts when the ranked list is ready, not when the vacancy is published.
- Non-priority families: assignment to a general pool of specialists, no SLA commitment shown to the employer.

## 8. Screens and tasks affected

| Item | Change |
|---|---|
| AD-04 | Add operating-model panel and per-family override; preview |
| EM-12 | Delegate can nominate establishment specialists (visible only when model A/H is enabled for the tenant) |
| RV-01, RV-02, RV-04 | Scope and labels by model |
| EM-07 | "Approved by" line with affiliation |
| SK-01, SH-05 | Invitation and consent copy by model |
| New task T-06-14 | Operating-model settings, permission resolution and RLS policies for establishment specialists |
| New task T-06-15 | Joining dispute task in reviewer queue |

These are recorded in docs 11 and 13.

## 9. Legal opinion: requirement and impact (non-blocking)

**Instruction (10 Dec 2026):** document the requirement and its impact; do not block unrelated development while awaiting it; keep reviewer configuration flexible.

| Item | Content |
|---|---|
| What is needed | A written legal opinion on the operating model (questions held in the working repository). |
| Decisions it informs | OD-01 reviewer placement, OD-22 candidate pool scope, OD-21 seeker acquisition (and قر-6, قر-25) |
| Impact if the answer favours model P (platform review) | Enable `review_mode = platform` defaults; platform-wide pool with consent; platform invitations |
| Impact if it favours model A (technology provider) | Enable `review_mode = establishment`; `pool_scope = tenant`; establishment invitations; dispute escalation to platform admin; consent copy per inviting establishment |
| Impact if it requires B/C (licence or licensed partner) | Same software as P; affiliation label and contractual pages change; no architectural change |
| What proceeds without it | Everything except **enabling** a reviewer model, a pool scope or invitations for real users. All development, staging, automated tests and simulated validation proceed using test accounts and synthetic data with each model exercised by configuration |
| What waits for it | Turning on a default reviewer model and pool scope in production; publishing consent texts that name the data controller and sharing scope |
| Latest useful date | Before production go-live (MS-10). Earlier is better because consent texts and the DPIA depend on it |
| Tracking | Decision log entry (T-00-01); decision pack (T-00-10) |

## 10. Proposed employer role and permission model (OD-15)

**Instruction (10 Dec 2026):** propose a minimal, practical model; avoid unnecessary complexity; configurable where appropriate. **Accepted by Prof. Mamdouh on 10 Dec 2026 as the provisional baseline**: keep it configurable and simple; the Client confirms it at Gate 1.

### 10.1 Two roles, one optional permission

| Role / permission | Who | Can | Cannot |
|---|---|---|---|
| **Establishment delegate** (المفوَّض), role | The authorized representative named at registration; at least one per establishment | Everything the HR officer can, on **all** vacancies; manage establishment profile; invite, deactivate and assign users; see all decision records; export | Review or approve shortlists (unless also given the specialist permission) |
| **HR officer** (مسؤول الموارد البشرية), role | Staff invited by a delegate | Create, classify and publish vacancies; work the approved shortlist and pipeline (interviews, offers, joining) on vacancies **assigned to them** (configurable: all vacancies) | Manage users or the establishment profile |
| **Establishment specialist** (مختص المنشأة), permission | A delegate or HR officer, nominated by a delegate and approved by an admin | Review and publish shortlists for their own establishment | Only exists when the tenant runs operating model A or H (§2); never sees other establishments |

### 10.2 Configurable switches (per establishment, admin-set)

| Switch | Default | Why configurable |
|---|---|---|
| HR officer vacancy scope: `assigned` or `all` | `assigned` | Small establishments often want everyone to see everything |
| Specialist permission available | Off | Only under model A/H, after the legal opinion |
| Self-review allowed for specialist | Off | Small establishments may have one person |
| Maximum delegates | 3 | Limits privilege sprawl |

### 10.3 Deliberately left out

Separate "hiring manager", "interviewer", "viewer" or "finance" roles; custom role builder; per-field permissions. These can be added later as permissions without changing the model.

### 10.4 Effect on build

Permission matrix (doc 19 §3, doc 04 authorization) uses two employer roles plus the optional permission; T-03-06, T-03-08, T-03-10, T-07-13 build against it. OD-15 status: **proposed, used as build baseline**.
