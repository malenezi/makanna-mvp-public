# privacy (M09)

Consent purposes, versioned texts, grant, decline, withdrawal and the consent guard. Requirements: C7.1, C7.2 (recording part), C2.7, BR-05. Task: T-04-06. Data-subject requests (T-04-12) and withdrawal propagation (T-06-12) come later.

- **Purposes.** `cv_processing`, `matching`, `share_with_employer`, `notifications_sms`, `notifications_email` (doc 05 recommended set). `share_with_employer` may merge into `matching` on legal advice. Every text is bilingual and flagged `provisional` until the DPIA approves it (OD-08, OD-21 and OD-22 affect the wording).
- **Records.** `core.consent_records` is append-only for the application (insert and select only) with row-level security per person; each row stores the text version shown. The latest record decides (`core.consent_state`). Unchanged decisions record nothing.
- **Version check.** A decision must name the current version, otherwise 409: what was shown is what is stored. A new version (AD-08, `POST /api/v1/admin/consent-purposes/{purpose}/versions`, reason required) keeps earlier grants valid and marks `newerTextAvailable`.
- **Withdrawal.** Recorded with `effective_by` = 24 hours later (C7.2), audited, and announced on the outbox (`consent.withdrawn`). Propagation (pool exclusion, purge) is T-06-12. What happens to open nominations is OD-27 (open): nothing is built for it.
- **Guard.** `ConsentService.isGranted(tx, userId, purpose)` returns true only under a standing grant. CV upload and AI jobs call it before any processing (T-04-08, increment 3).
- **API.** `GET/POST /api/v1/me/consents`, `GET /api/v1/me/consents/history`, `POST /api/v1/me/consents/{purpose}/withdraw` (seekers, `consent.self`); `GET /api/v1/admin/consent-purposes` and the version publish (administrators).
