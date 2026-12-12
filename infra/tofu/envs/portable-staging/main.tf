# Portable staging (T-11-06): one host, Docker Compose, synthetic data only, no cloud account (D-02).
# This root composes the provider-neutral modules; infra/staging/compose.yaml is its implementation and
# infra/tofu/check.sh verifies that the two agree. It declares no provider and creates no resource.
terraform {
  required_version = ">= 1.8"
}

variable "release" {
  description = "Release tag deployed by infra/staging/deploy.sh."
  type        = string
  default     = "local"
}

module "environment" {
  source              = "../../modules/environment"
  name                = "portable-staging"
  release             = var.release
  residency           = "local"
  synthetic_data_only = true
}

module "services" {
  source  = "../../modules/services"
  release = module.environment.spec.release
}

module "data_stores" {
  source      = "../../modules/data-stores"
  environment = module.environment.spec
}

output "environment" {
  value = module.environment.spec
}

output "services" {
  value = module.services.services
}

output "stores" {
  value = module.data_stores.stores
}
