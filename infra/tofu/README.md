# Infrastructure as code (OpenTofu)

Provider-neutral modules (T-11-06, doc 23 §12). Cloud selection is deferred until the implementing company is contracted (D-02): nothing here declares a provider or creates a resource, and no account exists.

| Path | Holds |
|---|---|
| `modules/environment` | The rules every environment meets: in-Kingdom residency for hosted environments, synthetic data outside production, RPO 1 h / RTO 8 h in production (N4), KMS-managed keys when hosted |
| `modules/services` | The five container services (web, core-api, worker, ai-service, keycloak): image, command, port, health path, and the names of the settings and secrets each reads |
| `modules/data-stores` | PostgreSQL 16 + pgvector, the cache (Valkey), object storage (S3 API) and ClamAV, with what each must provide per environment |
| `envs/portable-staging` | The root for portable staging; `infra/staging/compose.yaml` implements it |

`./check.sh` runs `tofu fmt -check`, `tofu validate` on every module and root, the contract tests (`envs/portable-staging/rules.tftest.hcl`, which also prove that unsafe environments are refused), and confirms that the Compose file implements every declared service, setting and secret. CI runs it in the `iac` job.

Provider modules (for staging, UAT and production in the Kingdom) go under `infra/tofu/<provider>/` once the provider is approved; they consume the outputs above and must keep every rule in `modules/environment`.
