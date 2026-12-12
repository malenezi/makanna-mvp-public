# Provider-neutral environment contract (T-11-06, doc 23 §12). It holds the rules every environment must
# satisfy whatever the provider: residency, recovery objectives, encryption and the images it runs.
# Provider-specific modules (after contracting, D-02) live under infra/tofu/<provider>/ and consume the
# `spec` output; nothing here creates a resource.
terraform {
  required_version = ">= 1.8"
}

variable "name" {
  description = "Environment name: portable-staging, staging, uat or production."
  type        = string
  validation {
    condition     = contains(["portable-staging", "staging", "uat", "production"], var.name)
    error_message = "name must be portable-staging, staging, uat or production."
  }
}

variable "release" {
  description = "Release tag shared by all images; the same images are promoted between environments."
  type        = string
  validation {
    condition     = can(regex("^[A-Za-z0-9._-]{1,64}$", var.release))
    error_message = "release must be 1-64 characters of letters, digits, dot, dash or underscore."
  }
}

variable "residency" {
  description = "Where data and processing live: local (portable staging on one host, synthetic data only) or sa (in-Kingdom)."
  type        = string
  validation {
    condition     = contains(["local", "sa"], var.residency)
    error_message = "residency must be local or sa."
  }
}

variable "synthetic_data_only" {
  description = "True everywhere except production (development uses data/synthetic only)."
  type        = bool
}

variable "recovery" {
  description = "Recovery objectives in hours (N4: RPO 1 h, RTO 8 h in production)."
  type        = object({ rpo_hours = number, rto_hours = number })
  default     = { rpo_hours = 24, rto_hours = 24 }
}

variable "kms_managed_keys" {
  description = "True when field and storage keys come from the provider's KMS (T-11-03); false only for portable staging."
  type        = bool
  default     = false
}

locals {
  shared_host = var.name == "portable-staging"
}

check "rules" {
  assert {
    condition     = local.shared_host || var.residency == "sa"
    error_message = "Every hosted environment keeps data and processing in the Kingdom (residency = sa)."
  }
  assert {
    condition     = var.name == "production" || var.synthetic_data_only
    error_message = "Only production may hold real personal data."
  }
  assert {
    condition     = var.name != "production" || (var.recovery.rpo_hours <= 1 && var.recovery.rto_hours <= 8)
    error_message = "Production needs RPO <= 1 h and RTO <= 8 h (N4)."
  }
  assert {
    condition     = local.shared_host || var.kms_managed_keys
    error_message = "Hosted environments take keys from the provider's KMS, never from files."
  }
  assert {
    condition     = !local.shared_host || var.residency == "local"
    error_message = "Portable staging runs on one host with synthetic data only (residency = local)."
  }
}

output "spec" {
  description = "Normalized environment description for provider modules."
  value = {
    name                = var.name
    release             = var.release
    residency           = var.residency
    synthetic_data_only = var.synthetic_data_only
    recovery            = var.recovery
    kms_managed_keys    = var.kms_managed_keys
    shared_host         = local.shared_host
  }
}
