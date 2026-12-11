# Analytics event plan without personal data · خطة أحداث التحليلات

Status: Draft v0.1 (T-00-05, MS-1), 10 Dec 2026. Requirement UX-06; SEC-05 (no personal data in analytics). Journeys from doc 08; screens from doc 11.

## 1. Principles

1. **No personal data.** No names, phones, emails, national IDs, CV text, skill text typed by a user, free-text reasons, IP addresses or precise location in any event.
2. **Pseudonymous actor id:** `actor` = HMAC-SHA-256(user id, analytics key), rotated yearly; the key never leaves the platform. Establishment ids are hashed the same way (`tenant`).
3. **Business facts come from the database, not from analytics.** Pipeline counts, time-to-shortlist and joining rates are computed from `reporting` views (T-10-04). Analytics measures **usability**: funnels, drop-off, errors, time on task.
4. **Closed property values.** Properties are enums, booleans, counts or buckets. Free text is never accepted; the event schema rejects unknown properties.
5. **Consent and pilot rules.** Analytics without personal data rests on legitimate interest (RoPA P-14); it can be switched off per environment. Development and staging send to a local sink only.
6. **In the Kingdom.** The analytics store runs in the KSA environment (residency map F-14).

## 2. Common envelope

| Field | Type | Example | Note |
|---|---|---|---|
| `event` | enum | `cv_upload_completed` | snake_case, past tense |
| `ts` | ISO 8601 UTC | `2026-12-10T08:00:00Z` | Server time |
| `actor` | string | `a_3f9c…` | Pseudonymous; absent before sign-in |
| `role` | enum | `seeker` · `employer` · `reviewer` · `admin` | |
| `tenant` | string | `t_91ab…` | Hashed establishment id; employer and reviewer events only |
| `locale` | enum | `ar` · `en` | |
| `device` | enum | `mobile` · `desktop` | From viewport width only |
| `screen` | enum | `SK-04` | Screen id from doc 11 |
| `session` | string | `s_…` | Random per session, not linked to the auth session id |
| `app_version` | string | `0.3.1` | |

## 3. Events per journey

### Shared (SH)

| Event | Screen | Properties |
|---|---|---|
| `page_viewed` | any | `screen` |
| `language_switched` | header | `from`, `to` |
| `otp_requested` | SH-02 | `channel` (sms/email) |
| `otp_verified` | SH-03 | `attempt` (1–5), `result` (ok/expired/wrong/locked) |
| `invitation_opened` | SH-05 | `invite_role`, `state` (valid/expired/used) |
| `system_state_shown` | SH-07 | `variant` (session-expired/denied/not-found/error/maintenance) |
| `how_it_works_viewed` | SH-08 | `from_screen` |
| `client_error` | any | `screen`, `error_code` (enum), never the message text |

### J-SK-1 First-time onboarding

| Event | Screen | Properties |
|---|---|---|
| `consents_saved` | SK-01 | `granted_count` (0–5), `matching_on` (bool), `cv_processing_on` (bool) |
| `cv_upload_started` | SK-04 | `file_type` (pdf/docx), `size_bucket` (<1 MB, 1–5, >5) |
| `cv_upload_completed` | SK-04 | `duration_bucket` (<10 s, 10–30, 30–60, >60), `result` (ok/rejected_type/rejected_size/malware/failed) |
| `cv_processing_finished` | SK-04 | `duration_bucket`, `skills_found_bucket` (0, 1–5, 6–15, >15) |
| `skills_reviewed` | SK-05 | `added_count`, `removed_count`, `confirmed_count` (counts only) |
| `profile_completed` | SK-03 | `completeness_bucket` (<50 %, 50–80, >80) |

### J-SK-2 Track a nomination and respond

| Event | Screen | Properties |
|---|---|---|
| `nomination_opened` | SK-07 | `status` (provisional status enum, OD-03), `reasons_count` |
| `reason_expanded` | SK-07 | `reason_type` (reason-code family, not text) |
| `interview_slot_chosen` | SK-08 | `slots_offered`, `slot_index` |
| `offer_responded` | SK-09 | `response` (accept/decline), `decline_reason_code` (enum, optional) |
| `joining_confirmed` | SK-10 | `result` (confirmed/disputed) |

### J-SK-3 Edit skills and re-match

| Event | Screen | Properties |
|---|---|---|
| `skill_added` | SK-05 | `source` (suggested/search), `taxonomy_level` (enum) |
| `skill_removed` | SK-05 | `source` (extracted/manual) |

### J-SK-4 Consent and data rights

| Event | Screen | Properties |
|---|---|---|
| `consent_withdrawn` | SK-12 | `purpose` (enum) |
| `data_request_submitted` | SK-13 | `type` (access/correction/deletion/copy) |

### J-EM-1 / J-EM-5 Establishment onboarding and users

| Event | Screen | Properties |
|---|---|---|
| `establishment_registration_submitted` | EM-01 | `fields_completed_pct` bucket |
| `pending_activation_viewed` | EM-02 | — |
| `establishment_user_invited` | EM-12 | `invite_role` |

### J-EM-2 Create, classify and publish a vacancy

| Event | Screen | Properties |
|---|---|---|
| `vacancy_draft_saved` | EM-05 | `step` |
| `vacancy_classification_reviewed` | EM-06 | `suggestion_accepted` (bool), `skills_added`, `skills_removed` |
| `vacancy_published` | EM-06/07 | `family` (job-family id, reference data), `time_to_publish_bucket` |

### J-EM-3 From shortlist to joining

| Event | Screen | Properties |
|---|---|---|
| `shortlist_viewed` | EM-07 | `candidates_count` |
| `candidate_opened` | EM-08 | `rank_bucket` (1–3, 4–10, >10) |
| `pipeline_status_changed` | EM-08…EM-11 | `from`, `to` (provisional statuses), `reason_code` (enum) |
| `interview_slots_offered` | EM-09 | `slots_count` |
| `offer_issued` | EM-10 | — |

### J-EM-4 Indicators

| Event | Screen | Properties |
|---|---|---|
| `dashboard_viewed` | EM-03 | — |
| `export_downloaded` | EM-03 | `format` (csv) |

### J-RV-1…3 Review

| Event | Screen | Properties |
|---|---|---|
| `review_queue_viewed` | RV-01 | `items_count` |
| `review_workspace_opened` | RV-02 | `candidates_count` |
| `evidence_drawer_opened` | RV-02 | `evidence_type` (skill/experience/language) |
| `candidate_decision` | RV-02 | `action` (approve/remove/reorder/add), `reason_code` (enum) |
| `candidate_added_from_pool` | RV-04 | `search_used` (bool) |
| `shortlist_published` | RV-05 | `approved_count`, `overrides_count`, `time_in_review_bucket` |
| `rematch_requested` | RV-02 | `overrides_preserved` (count) |

### J-AD-1…7 Admin (separate host)

| Event | Screen | Properties |
|---|---|---|
| `establishment_status_changed` | AD-02 | `to` (active/suspended/rejected) |
| `role_granted` / `role_revoked` | AD-03 | `role` |
| `scoring_config_released` | AD-06 | `harness_passed` (bool) |
| `audit_chain_verified` | AD-10 | `result` (ok/broken) |
| `data_request_closed` | AD-09 | `type`, `duration_bucket` |

## 4. Funnels and measures

| Measure | Events | Use |
|---|---|---|
| Onboarding completion | `invitation_opened` → `otp_verified` → `consents_saved` → `cv_upload_completed` → `skills_reviewed` | Find drop-off steps (R1/R2 validation, doc 22) |
| CV processing within 60 s | `cv_processing_finished.duration_bucket` | SLA trend (business metric also from DB) |
| Vacancy publishing effort | `vacancy_draft_saved` → `vacancy_published` | Classification usability |
| Review effort | `review_workspace_opened` → `shortlist_published` | Reviewer workload (doc 19) |
| Error hotspots | `client_error`, `system_state_shown` by `screen` | Quality |

## 5. PII review checklist (every new or changed event)

- [ ] No property can contain a name, phone, email, ID, address, CV text or user-typed text.
- [ ] Every property is an enum, boolean, count or bucket, with its values listed here.
- [ ] Counts that could single out one person in a small establishment are bucketed.
- [ ] `actor` and `tenant` are pseudonymous hashes; no raw ids.
- [ ] No URL with path parameters that identify a person or record is sent (send `screen` instead).
- [ ] The event schema in `packages/contracts` rejects unknown properties.
- [ ] A test asserts that the analytics payload passes the PII scrubber unchanged (T-11-02).
- [ ] Reviewed by a second person in the PR.
