# M14 · integration-ports (منافذ التكامل)

Keeps every external system replaceable (doc 04 §9, X1). Modules depend on the port interfaces in
`application/ports.ts`; adapters are chosen in `integration-ports.module.ts` from configuration.

| Port                                                                                                        | Adapter now                                                               | Next                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `SmsPort`                                                                                                   | `DevOutboxSmsAdapter`: writes to `DEV_OUTBOX_DIR`, synthetic numbers only | Licensed Saudi provider (T-10-02, blocked on provider and sender ID). Sign-in codes are sent by the Keycloak extension's own HTTP port. |
| `EmailPort`                                                                                                 | `DevOutboxEmailAdapter`: synthetic addresses only                         | In-Kingdom provider (T-10-02)                                                                                                           |
| `ObjectStoragePort`                                                                                         | stub (`not_connected`)                                                    | S3-compatible adapter with quarantine (T-04-08)                                                                                         |
| `AnalyticsExportPort`                                                                                       | stub                                                                      | CSV and read-only API (MS-5)                                                                                                            |
| `IdentityVerificationPort`, `EstablishmentRegistryPort`, `QualificationVerificationPort`, `JobExchangePort` | stub                                                                      | Design only: no connection without an agreement and Client approval                                                                     |

Rules:

- Stubs fail with `INTEGRATION_NOT_CONNECTED` (501); nothing silently depends on a system that does not exist.
- Production refuses to start with the development messaging adapters.
- `GET /api/v1/admin/integrations` (`integration.read`, administrators) reports adapter and status per port, never secrets or endpoints.
- No government integration is implied or built.
