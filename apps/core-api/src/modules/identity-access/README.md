# identity-access (M01)

Requirements: C1.3, C1.4, C1.5, SEC-06; ADR-004, ADR-005. Tasks: T-03-06 (this module's guard), T-03-07 (context), T-03-10 (invitations, later).

- Access tokens come from Keycloak and are verified against the realm keys (issuer, audience, expiry, algorithm).
- The global `AuthGuard` denies by default. Each operation declares `@Permission('<key>')`, the same key as its OpenAPI `x-permission`; the key must exist in `packages/contracts/permissions/matrix.json`.
- 401 without a valid token, 403 when the role may not use the operation, 404 for records the caller may not know exist (enforced by row-level security in the database).
- Roles come only from the token (`realm_access.roles`); the establishment from the `establishment_id` claim. Neither is ever read from the request body.
- Role names follow the provisional OD-15 baseline (doc 19 §10).
