# Provider-neutral data stores (doc 23 §12 portability rules): community PostgreSQL 16 with pgvector,
# a Valkey/Redis-protocol cache, S3-compatible object storage, and ClamAV for upload scanning.
terraform {
  required_version = ">= 1.8"
}

variable "environment" {
  description = "The `spec` output of the environment module."
  type = object({
    name                = string
    residency           = string
    synthetic_data_only = bool
    recovery            = object({ rpo_hours = number, rto_hours = number })
    kms_managed_keys    = bool
    shared_host         = bool
    release             = string
  })
}

variable "postgres_version" {
  type    = number
  default = 16
  validation {
    condition     = var.postgres_version == 16
    error_message = "The product is built and tested on PostgreSQL 16."
  }
}

locals {
  hosted = !var.environment.shared_host
}

output "stores" {
  description = "What each store must provide; provider modules choose the managed service that meets it."
  value = {
    postgres = {
      version             = var.postgres_version
      extensions          = ["vector", "pgcrypto"]
      databases           = ["makanna", "keycloak"]
      login_roles         = ["makanna_owner", "makanna_app", "keycloak"]
      point_in_time       = local.hosted
      backup_region_in_sa = local.hosted
      encrypted_at_rest   = local.hosted
      rpo_hours           = var.environment.recovery.rpo_hours
    }
    cache = { protocol = "redis", engine = "valkey", persistence = false }
    object_storage = {
      api       = "s3"
      buckets   = ["cv-documents", "audit-anchors"]
      versioned = local.hosted
      encrypted = local.hosted
      # Portable staging keeps files on a local volume (dev-fs adapter); the S3 adapter is open (R-5).
      adapter = local.hosted ? "s3" : "dev-fs"
    }
    malware_scanning = { engine = "clamav", signatures = "official", fail_closed = true }
  }
}
