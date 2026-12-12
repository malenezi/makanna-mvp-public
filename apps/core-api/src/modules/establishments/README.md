# establishments (M02)

Requirements: C3.1, C1.5, C1.7. Tasks: T-03-07 (table and tenant policy), T-04-05 (register, activate, suspend, reject).

- `core.establishments` is the tenant: its policy compares `id` with the context establishment.
- `GET /api/v1/establishments/{id}` returns 404 for an establishment the caller may not see, including a malformed id.

## Registration and activation (T-04-05, J-EM-1)

1. The administrator creates the establishment in `draft` (`POST /api/v1/establishments`) and invites its delegate with the existing invitation flow.
2. The delegate completes the EM-01 data (`PATCH /api/v1/establishments/{id}`): Arabic name, optional English name, commercial registration number (10 digits, format check only, never verified; Arabic-Indic digits are converted), economic activity from the published reference data, size band, city, contact person and email.
3. The delegate submits (`POST …/submit`); every EM-01 field must be present. Status becomes `pending` (pending activation).
4. The administrator activates, rejects with a reason, later suspends with a reason or reinstates (`POST …/activate|reject|suspend|reinstate`). A rejected establishment can be edited and resubmitted.

- **State machine.** `domain/establishment.ts` holds the transition table; migration 0007 enforces the same pairs with a trigger, so direct SQL cannot skip it. Any other move is 409 `CONFLICT`.
- **Who.** Delegate: edit and submit the own establishment. HR officer: read only. Administrator: create, list, decide. Another establishment gets 404.
- **Audit and events.** `establishment.created|updated|submitted|activated|rejected|suspended|reinstated`; updates record field names only, never contact details. Status changes go to the outbox for notifications (T-10-03). A reason containing personal data is refused.
- **Duplicates.** A CR number used by another establishment is not blocked (J-EM-1: administrator resolution); the administrator view shows `duplicateCrCount`.
- **Provisional configuration.** Size-band codes (`ESTABLISHMENT_SIZE_BANDS`, default `micro,small,medium,large`): the sources name a size band but define none, so the Client confirms them.
- **BR-06.** Only `active` establishments publish; the guard sits with vacancies (T-04-10).
