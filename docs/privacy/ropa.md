# Record of processing activities (RoPA) · سجل أنشطة المعالجة

Status: Draft v0.1 (T-00-08). Controller: the implementation partner, placeholder until the Client confirms the legal entity. Processors: implementing company and the selected cloud provider (deferred to contracting). DPO: to be appointed by the Client.

Legend. **Legal basis**: `LB-?` placeholder for the DPO and legal opinion; the proposed basis is shown in brackets. **Retention**: `R-?` placeholder (OD-08); stored as configuration in M09 retention jobs (T-04-13). **Store** names follow doc 04 §7.3. All stores are in the Kingdom (see the residency map).

| # | Activity | Data subjects | Personal data | Purpose | Legal basis | Retention | Store | Recipients | Module / task |
|---|---|---|---|---|---|---|---|---|---|
| P-01 | Account and authentication | Seekers, employer users, reviewers, admins | Phone, email, OTP events, session metadata | Provide access; prevent abuse | LB-01 [contract / legitimate interest] | R-01 [account life + period] | Keycloak DB; `core` | None external except SMS/email provider (OTP) | M01, T-03-01…T-03-05 |
| P-02 | Invitations | Invitees | Phone or email, role, establishment | Invitation-only pilot | LB-02 [legitimate interest] | R-02 [until accepted or expiry + short period] | `core` | SMS/email provider | M01, T-03-10 |
| P-03 | Consent management | Seekers | Consent per purpose, text version, timestamps | Evidence of consent; enforce withdrawal | LB-03 [legal obligation] | R-03 [life of processing + evidence period] | `core`, `audit` | None | M09, T-04-06 |
| P-04 | Seeker profile | Seekers | Name, contact, city, education, experience, preferences | Build a profile for matching | LB-04 [consent: `matching`] | R-04 | `core` (identifiers column-encrypted) | Reviewers (assigned); employers after approval (minimized) | M03, T-04-07 |
| P-05 | CV processing | Seekers | CV file, extracted text, OCR output, skills with spans | Extract skills | LB-05 [consent: `cv_processing`] | R-05 [file shorter than extracted skills, per DPIA] | Object storage, `core` | Model endpoint receives masked text only | M03, A01–A03, T-04-08, T-05-04, T-05-05 |
| P-06 | Embeddings and matching | Seekers | Masked text, embeddings, scores, reasons | Rank candidates for vacancies | LB-06 [consent: `matching`] | R-06 [deleted on withdrawal ≤ 24 h] | `core` (pgvector) | Reviewers (assigned) | M06, A04–A06, T-05-07, T-05-08 |
| P-07 | Human review | Seekers; reviewers (as actors) | Shortlist, evidence, decisions, reasons | Human approval before sharing (BR-01) | LB-07 [consent: `matching`; legitimate interest for reviewer records] | R-07 | `core`, `audit` | None external | M07, T-06-04, T-06-05 |
| P-08 | Sharing with employer | Seekers | Approved shortlist with minimized fields | Recruitment by the establishment | LB-08 [consent: `share_with_employer` or merged into `matching`, per legal opinion] | R-08 | `core` (RLS view) | Establishment users of that vacancy | M08, T-06-07 |
| P-09 | Pipeline: interview, offer, joining | Seekers; employer users | Statuses, slots, offer response, joining confirmation | Track outcomes | LB-09 [contract steps / consent] | R-09 | `core`, `reporting` (pseudonymous) | Establishment; Client BI (aggregates) | M08, T-06-08…T-06-10 |
| P-10 | Establishments and employer users | Employer users | Name, role, contact, establishment | Operate tenant accounts | LB-10 [contract] | R-10 | `core` | None external | M02, T-04-05 |
| P-11 | Data-subject requests | Seekers | Request type, status, fulfilment record | Exercise PDPL rights | LB-11 [legal obligation] | R-11 [evidence period] | `core`, `audit` | None external | M09, T-04-12 |
| P-12 | Notifications | Seekers, employer users | Recipient, template, delivery status | Inform about steps | LB-12 [consent: `notifications_sms`, `notifications_email`] | R-12 [delivery logs short] | `core` | SMS / email providers | M10, T-10-03 |
| P-13 | Audit log | All actors | Actor id and role, action, entity, before/after | Accountability (BR-08) | LB-13 [legal obligation / legitimate interest] | R-13 [longest required period] | `audit`, object-lock anchors | Admins (read) | M12, T-04-01 |
| P-14 | Product analytics | All users (pseudonymous) | Event name, pseudonymous id, non-personal properties | Improve the service | LB-14 [legitimate interest; no personal data by design] | R-14 | Analytics store (KSA) | Client (aggregates) | T-00-05 |
| P-15 | AI evaluation and monitoring | None in MVP (synthetic data) | Synthetic dataset; production metrics without personal data | Quality and fairness | n/a while synthetic; LB-15 if real data is ever used (requires DPIA) | R-15 | Evaluation storage | None | A08, T-05-10, T-05-13 |
| P-16 | Backups | All | Copies of the above | Recovery | Same as source | Backup window | Backups (KSA) | None | T-11-09 |
| P-17 | Security logs | All | Scrubbed technical events, IP addresses at edge | Security monitoring | LB-17 [legitimate interest] | R-17 | Observability (KSA) | Implementing company (operations) | T-11-08 |

## Checks before real data

- [ ] Controller entity, DPO and contact confirmed by the Client.
- [ ] Every `LB-?` and `R-?` placeholder replaced by the DPO / legal opinion and entered in configuration.
- [ ] Processor agreements with the implementing company and cloud provider (contracting).
- [ ] DPIA approved (قر-17) and environment guard switched to allow real data in production only.
