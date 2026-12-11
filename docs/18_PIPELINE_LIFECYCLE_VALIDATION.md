# 18 · Pipeline Lifecycle Validation

Status: Phase 2 draft v0.1, 10 Dec 2026. Decision owner: Client (قر-26, OD-03, OD-14, OD-24). This document uses the **RFP's eight statuses as the provisional UX baseline**, documents the discrepancy with the other sources, and validates the lifecycle against the business workflows.

## 1. The three sources

| # | RFP §3.4 (contract) | Technical reference ق6 / strategy §151.5 (recommended) | Outcome ladder, strategy §151.4 (approved) |
|---|---|---|---|
| 1 | Matched (pending review) | Draft (seeker) | Application or nomination |
| 2 | Approved & shared | Submitted (seeker, with consent) | Approved shortlist |
| 3 | Interview scheduled | Under review (system, then specialist) | Interview |
| 4 | Interviewed | Interview | Offer |
| 5 | Offer issued | Offer | Offer accepted |
| 6 | Offer accepted | Offer accepted / declined (seeker) | **Joined** (first rung where "employment" may be claimed) |
| 7 | Joined (confirmed) | Joining: joined / did not join (classified reason) / postponed (employer, seeker confirms) | Retention |
| 8 | Closed (reason code), from any open status | Closed (classified reason), by employer, specialist or seeker depending on reason | Progression |

## 2. Discrepancies and how the UX baseline handles them

| # | Discrepancy | Effect if ignored | UX baseline handling | Status |
|---|---|---|---|---|
| D-1 | TR starts with **Draft/Submitted** (seeker applies); RFP starts with **Matched** (system nominates) | Two different products | RFP: nomination model. Draft/Submitted exist only if seeker self-application is enabled (OD-10, off) | Baseline = RFP |
| D-2 | TR's **Under review** vs RFP's **Matched (pending review)** | Same meaning, different label | One state, code `matched`; label «بانتظار المراجعة» for reviewer and admin; **invisible to seeker and employer** ⟨OD-18⟩ | Label choice open |
| D-3 | RFP splits **Interview scheduled / Interviewed**; TR has one **Interview** | Finer tracking in RFP | Keep RFP's two states; the interview outcome (pass, not pass, no-show) is recorded on leaving *Interviewed* | Baseline = RFP |
| D-4 | TR records **offer declined** as a status; RFP has no such status | Declines lost | Declined offer → `closed` with reason `offer_declined` (by seeker). Indicator "offer acceptance rate" counts it | Baseline = RFP + reason code |
| D-5 | TR has **did not join** and **postponed**; RFP has only *Joined (confirmed)* | Outcome ambiguity | *Did not join* → `closed` with reason `did_not_join:{sub-reason}`. *Postponed* → attribute on `offer_accepted` (`expected_join_date` moved, count of postponements) with a reminder | Proposed, OD-24 |
| D-6 | TR: joining confirmed by employer **and** seeker; RFP: "Joined (confirmed)" without saying by whom | Unverified outcome claims | Employer records; seeker confirms; disagreement → specialist (§5). Seeker step configurable | Proposed, OD-14 |
| D-7 | TR: Closed can be set by **employer, specialist or seeker** by reason; RFP silent | Wrong actor closes | Reason codes carry the allowed actor (§4.2) | Proposed, OD-03 |
| D-8 | TR: no "contract" status (contracts out of scope) | — | Same in baseline: *Offer issued* is a record, not a contract | Aligned |

## 3. State machine (UX baseline)

```mermaid
stateDiagram-v2
  [*] --> matched: system nominates
  matched --> approved_shared: reviewer publishes shortlist
  matched --> closed: reviewer excludes, vacancy closed
  approved_shared --> interview_scheduled: employer books, seeker picks slot
  approved_shared --> closed: employer not proceeding, seeker withdraws
  interview_scheduled --> interviewed: employer records outcome
  interview_scheduled --> closed: no-show, cancelled, seeker withdraws
  interviewed --> offer_issued: employer issues offer
  interviewed --> closed: not selected
  offer_issued --> offer_accepted: seeker accepts
  offer_issued --> closed: seeker declines, offer withdrawn
  offer_accepted --> joined: employer records joining, seeker confirms
  offer_accepted --> closed: did not join
  joined --> [*]
  closed --> [*]
```

Notes:
- An *interview_scheduled → interview_scheduled* reschedule is an event, not a state change.
- A *closed* record keeps the status it was closed from (`closed_from`), so funnels stay accurate.
- Exclusion at review time is not a pipeline rejection visible to anyone except reviewer and admin. The seeker never sees it (BR-02 spirit: no automatic rejection; human exclusions are logged with reason).

## 4. Transition permissions and copy

### 4.1 Forward transitions

| From → To | Who may perform (default) | Configurable? | Employer label | Seeker label | Notification |
|---|---|---|---|---|---|
| — → matched | System | No | (not shown) | (not shown) | Reviewer queue |
| matched → approved_shared | Reviewer (permission) | Who holds reviewer permission (doc 19) | «قائمة معتمدة» | «رُشّحتَ لوظيفة» | Employer + seeker |
| approved_shared → interview_scheduled | Employer offers slots; seeker picks | Employer may book directly | «مقابلة مجدولة» | «لديك مقابلة» | Both |
| interview_scheduled → interviewed | Employer | No | «أُجريت المقابلة» | «أُجريت المقابلة» | Seeker |
| interviewed → offer_issued | Employer | No | «عرض صادر» | «وصلك عرض» | Seeker |
| offer_issued → offer_accepted | Seeker | Employer may record on seeker's behalf with note ⟨OD-03⟩ | «عرض مقبول» | «قبلتَ العرض» | Employer |
| offer_accepted → joined | Employer records date; seeker confirms ⟨OD-14⟩ | Seeker step on/off | «باشر العمل» (+ «بانتظار تأكيد المرشح» until confirmed) | «أكّد مباشرتك العمل» | Both; reviewer on dispute |

### 4.2 Closing reasons (reason code → allowed actor)

| Reason code | Arabic label | Allowed actor | From states |
|---|---|---|---|
| `excluded_at_review` | استُبعد عند المراجعة | Reviewer | matched |
| `vacancy_closed` | أُغلقت الوظيفة | Employer, admin | any open |
| `vacancy_filled` | شُغلت الوظيفة | System (when vacancy reaches headcount) | any open |
| `employer_not_proceeding` | لم تواصل المنشأة | Employer | approved_shared, interview_scheduled |
| `not_selected` | لم يُختر بعد المقابلة | Employer | interviewed |
| `no_show_interview` | لم يحضر المقابلة | Employer | interview_scheduled |
| `offer_declined` | اعتذر عن العرض | Seeker (or employer on behalf, with note) | offer_issued |
| `offer_withdrawn` | سُحب العرض | Employer | offer_issued, offer_accepted |
| `did_not_join:{reason}` | لم يباشر: {سبب} | Employer, confirmed per §5 | offer_accepted |
| `seeker_withdrew` | انسحب المرشح | Seeker | any open |
| `consent_withdrawn` | سُحبت الموافقة | System | any open |
| `admin_closed` | أغلقته الإدارة | Admin (reason text required) | any |

`did_not_join` sub-reasons (proposed list, Client to confirm): accepted another offer, personal circumstances, location, compensation, start date, unknown.

## 5. Joining confirmation and disagreement (OD-14, OD-24)

```mermaid
flowchart TB
  A[Offer accepted] --> B{Employer records}
  B -->|Joined, date| C[Status: joined, pending seeker confirmation]
  B -->|Postponed, new date| P[Stay offer_accepted, reminder on new date]
  B -->|Did not join, reason| D[Status: closed did_not_join, pending seeker confirmation]
  C --> E{Seeker responds}
  D --> E
  E -->|Confirms| F[Outcome confirmed]
  E -->|Disputes with note| G[Reviewer task: resolve dispute]
  E -->|No response in 7 days| H[Outcome stands, marked confirmed by establishment only]
  G --> F
  P --> B
```

- Indicators count *joined* only when confirmed by both, or by the establishment with no dispute after the response window. Tiles read «باشروا العمل (بتأكيد المنشأة)» (doc 15 S-05).
- The dispute task appears in the reviewer queue with both statements; the reviewer records the resolved outcome and a reason. Audit holds all three statements.
- Postponement: maximum count and maximum delay are configurable; after the limit the employer must choose joined or did not join.
- The 7-day window is a placeholder ⟨OD-24⟩.

## 6. Validation against business workflows

Each workflow from doc 01 §8 and doc 08 was walked through the state machine.

| Workflow / journey | Path through states | Result | Issues found and resolution |
|---|---|---|---|
| Happy path (J-EM-3, J-SK-2) | matched → approved_shared → interview_scheduled → interviewed → offer_issued → offer_accepted → joined | ✓ | — |
| Reviewer excludes a candidate (J-RV-1) | matched → closed(`excluded_at_review`) | ✓ | Seeker must not be notified; confirmed in §4.2 |
| Reviewer adds a candidate from pool (J-RV-2) | (manual) → matched (source = reviewer) → approved_shared | ✓ | Record `source=reviewer_added` so indicators can separate system vs human nominations |
| Re-match after skills edit (J-RV-3, J-SK-3) | New `matched` rows for new candidates; existing approved rows untouched | ✓ | Re-match never downgrades an approved or later state; overrides preserved (BR-04) |
| Employer rejects the whole shortlist | approved_shared → closed(`employer_not_proceeding`) for each, then request new list | ⚠ | **Gap:** no "request another list" action in the RFP. Proposed: employer action «طلب قائمة إضافية» with reason, which reopens review for that vacancy. Added as OD-25 |
| Seeker no-show at interview | interview_scheduled → closed(`no_show_interview`) | ✓ | Seeker sees "لم تحضر المقابلة"; seeker may dispute through support (C10) |
| Seeker declines offer | offer_issued → closed(`offer_declined`) | ✓ | Optional reason from a list |
| Offer accepted, joining postponed twice, then joins | offer_accepted (postponed ×2) → joined | ✓ | Postponement count visible on EM-11 |
| Offer accepted, did not join, seeker disputes | offer_accepted → closed(`did_not_join`) → dispute → reviewer resolves | ✓ | §5 |
| Seeker withdraws consent mid-pipeline (J-SK-4) | any → closed(`consent_withdrawn`) | ✓ | Employer sees anonymized "انسحب المرشح"; data handled per retention ⟨OD-08⟩ |
| Vacancy filled by another candidate | others → closed(`vacancy_filled`) | ✓ | Seekers told politely: "شُغلت الوظيفة" |
| Same seeker nominated for two vacancies | Two independent pipeline records | ✓ | Seeker home shows both; accepting one offer does not auto-close others (no automatic decisions); employer sees "قبل عرضًا آخر" only if seeker chooses to share ⟨OD-26⟩ |
| Establishment deactivated mid-pipeline | Records frozen, read-only; admin decides | ✓ | Admin bulk-close with `admin_closed` |
| Employer wants to interview without scheduling in system | approved_shared → interview_scheduled (employer books directly, slot entered) | ✓ | Configurable "direct booking" |
| Multi-headcount vacancy | Per-candidate pipelines until headcount reached → `vacancy_filled` for the rest | ✓ | Headcount field already in EM-05 |

## 7. Per-role view of each status

| Status | Seeker sees | Employer sees | Reviewer sees | Admin sees |
|---|---|---|---|---|
| matched | — | — | ✓ in queue | ✓ |
| approved_shared | «رُشّحتَ» + why | Candidate in shortlist | ✓ | ✓ |
| interview_scheduled | Date, place/link | Date, candidate | ✓ | ✓ |
| interviewed | «أُجريت المقابلة» | Outcome field | ✓ | ✓ |
| offer_issued | Offer summary, respond | «بانتظار رد المرشح» | ✓ | ✓ |
| offer_accepted | Expected start date | Record joining when due | ✓ | ✓ |
| joined | «أكّد مباشرتك» then «باشرتَ العمل» | «باشر العمل» (+ confirmation state) | ✓ | ✓ |
| closed | Reason in neutral wording (never shown for `excluded_at_review`) | Reason | ✓ | ✓ |

## 8. New open decisions from this validation

Both stay open by instruction of 10 Dec 2026; the suggestions below are not adopted (see §9).

| ID | Question | Suggestion for discussion (not adopted) |
|---|---|---|
| OD-25 | May an employer request an additional list for a vacancy after reviewing the shortlist? | Yes, with reason; reopens review |
| OD-26 | When a seeker accepts one offer, are other open nominations affected? | No automatic change; seeker is prompted to withdraw from others |

Both are added to doc 01 §11 and doc 16.

## 9. Operational implications of OD-25 and OD-26 (kept open)

Both decisions stay **open**. Nothing in the implementation assumes an answer: the behaviour below is what each option would mean, so the Client can decide with the consequences in view. Until decided, the build includes neither the "request another list" action nor any cross-nomination automation; T-00-01 records both as open.

### OD-25 · May an employer request an additional list?

| | Option 1: Yes, with a reason | Option 2: No; employer closes and the vacancy is re-published |
|---|---|---|
| Employer experience | One action in the vacancy file; reason required; review reopens on the same vacancy | Employer closes candidates, edits the vacancy, publishes again; history spread across two review cycles |
| Reviewer workload | Extra review cycles; needs a cap per vacancy (for example 2) and an SLA for the second list | Same cycles, but arrive as "new" vacancies with less context |
| Data and audit | New `review_round` number on the vacancy; decision record shows each round and its reason | No new concept; rounds inferred from re-publication |
| Indicators | "Shortlists per vacancy" becomes meaningful; time-to-shortlist must count rounds | Time-to-fill restarts at re-publication, which flatters the figure |
| Risk | Employers may use it to "shop" for candidates; reviewers may feel overruled | Employers may abandon the platform when a list is weak |
| Build impact | M07 + M08: review round, employer action, reviewer queue tag; about 2–3 tasks of work | None |
| Needed by | Week 26 (MVP increment 2); not needed for Gate 2 | — |

### OD-26 · Does accepting one offer affect the seeker's other nominations?

| | Option 1: No automatic change; seeker is prompted to withdraw from others | Option 2: Other open nominations close automatically (`seeker_withdrew`) | Option 3: Other employers are told "accepted another offer" |
|---|---|---|---|
| Fit with business rules | Consistent with "no automatic decisions" | Conflicts with BR-02 spirit (automatic closure of a person's opportunities) | Shares information about the seeker with a third party: needs consent purpose |
| Seeker experience | One prompt after acceptance listing other nominations | Silent loss of options; must be explained | Privacy concern |
| Employer experience | May keep interviewing a candidate who has accepted elsewhere until the seeker withdraws | Clean pipelines | Clear information |
| Data governance | None new | None new | New consent purpose and text (M09) |
| Indicators | Offer-acceptance rate unaffected; some stale pipelines | Clean funnel | Clean funnel |
| Build impact | Small (prompt in SK-09) | Small, but must be audited as a system action | Medium (consent + notification) |
| Needed by | Week 21 (MVP increment 1) | — | — |
