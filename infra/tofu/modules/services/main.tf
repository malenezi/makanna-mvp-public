# Provider-neutral container services (ADR-016: containers, no Kubernetes initially). Each service is an
# image, a command, a port and the names (never the values) of the settings it reads. Provider modules
# map this to their container service; portable staging maps it to infra/staging/compose.yaml.
terraform {
  required_version = ">= 1.8"
}

variable "release" {
  type = string
}

variable "image_prefix" {
  description = "Image name prefix; a registry path in hosted environments."
  type        = string
  default     = "makanna"
}

variable "replicas" {
  description = "Instances per stateless service."
  type        = map(number)
  default     = {}
}

locals {
  image = { for app in ["web", "core-api", "ai-service", "keycloak"] : app => "${var.image_prefix}/${app}:${var.release}" }
  services = {
    web = {
      image    = local.image["web"]
      command  = null
      port     = 3000
      health   = "/ar"
      public   = true
      secrets  = ["SESSION_SECRET"]
      settings = ["CORE_API_URL", "APP_BASE_URL", "OIDC_ISSUER", "OIDC_INTERNAL_ISSUER"]
    }
    core-api = {
      image    = local.image["core-api"]
      command  = ["node", "dist/main.js"]
      port     = 3001
      health   = "/health/ready"
      public   = false
      secrets  = ["DATABASE_URL", "KEYCLOAK_CLIENT_SECRET", "AI_SERVICE_SECRET", "FIELD_ENCRYPTION_KEY", "STORAGE_UPLOAD_SECRET"]
      settings = ["OIDC_ISSUER", "OIDC_JWKS_URL", "KEYCLOAK_URL", "VALKEY_URL", "AI_SERVICE_URL", "STORAGE_DRIVER", "WEB_BASE_URL", "AUDIT_ANCHOR_DIR"]
    }
    worker = {
      image    = local.image["core-api"]
      command  = ["node", "dist/worker.js"]
      port     = null
      health   = null
      public   = false
      secrets  = ["DATABASE_URL", "AI_SERVICE_SECRET", "FIELD_ENCRYPTION_KEY"]
      settings = ["AI_SERVICE_URL", "VALKEY_URL"]
    }
    ai-service = {
      image    = local.image["ai-service"]
      command  = null
      port     = 8000
      health   = "/health/ready"
      public   = false
      secrets  = ["MAKANNA_AI_SERVICE_SECRET"]
      settings = ["MAKANNA_AI_CORE_BASE_URL", "MAKANNA_AI_SCANNER", "MAKANNA_AI_CLAMD_HOST", "MAKANNA_AI_NER_BACKEND", "MAKANNA_AI_EMBEDDING_PROVIDER", "MAKANNA_AI_OCR_BACKEND"]
    }
    keycloak = {
      image    = local.image["keycloak"]
      command  = null
      port     = 8080
      health   = "/health/ready"
      public   = true
      secrets  = ["KC_DB_PASSWORD", "KC_BOOTSTRAP_ADMIN_PASSWORD"]
      settings = ["KC_HOSTNAME", "KC_DB_URL"]
    }
  }
}

output "services" {
  description = "Service definitions keyed by name, with replica counts (default 1)."
  value       = { for k, s in local.services : k => merge(s, { replicas = lookup(var.replicas, k, 1) }) }
}

output "images" {
  description = "The four images of the release; promotion reuses them unchanged."
  value       = local.image
}
