# Personal-data breach response procedure · إجراء الاستجابة لتسرب البيانات الشخصية

Status: Draft v0.1 (T-00-08). Owner in operation: the implementing company's security lead with the Client's DPO. Roles are placeholders until contracting (doc 21 §12).

## 1. Timeline

| Step | When | Who | Output |
|---|---|---|---|
| 1. Detect and log | On first signal (alert, report, audit-chain verification failure) | On-call engineer | Incident record with time of awareness |
| 2. Triage | Within 4 hours | Security lead | Is personal data involved? Scope estimate; severity |
| 3. Contain | Immediately after triage | Engineering | Revoke credentials or tokens, isolate component, block path, preserve evidence |
| 4. Assess | Within 24 hours | Security lead + DPO | Data categories, number of individuals, likely harm, cause |
| 5. Notify SDAIA | **Within 72 hours of awareness** | DPO (Client as controller) | Notification through SDAIA's channel. Current regulations require it where harm is likely; the October 2026 draft would require it for every breach. Plan for the stricter rule. |
| 6. Notify individuals | Without undue delay where the breach may cause harm | DPO | Plain Arabic and English notice: what happened, data affected, steps taken, what the person can do, contact |
| 7. Recover | After containment | Engineering | Restore from clean backups if needed; verify audit chain |
| 8. Review | Within 10 working days | All | Post-incident report; actions linked to tasks; threat model updated |

## 2. Notification content (minimum)

Description of the breach; categories and approximate number of individuals and records; likely consequences; measures taken or proposed; DPO contact; time of awareness and of notification. Keep the evidence and the decision record for each notification decision, including a decision not to notify individuals.

## 3. Technical support built into the platform

| Capability | Purpose | Task |
|---|---|---|
| Hash-chained audit log with daily verification | Detect tampering; reconstruct actions | T-04-01 |
| Scrubbed structured logs with request ids | Investigate without spreading personal data | T-11-02 |
| Alerts on authentication anomalies, mass reads, cost spikes | Early detection | T-11-08, T-05-13 |
| Access-review export | Identify accounts with access | T-09-03 |
| Token and session revocation | Containment | T-03-01 |
| Backup and PITR with restore drill | Recovery | T-11-09 |
| Per-store deletion saga | Remove leaked derivatives when required | T-04-12 |

## 4. Rehearsal

One tabletop exercise before go-live (T-11-12) using a synthetic scenario. No real data is used in rehearsals.
