# The environment contract refuses unsafe combinations (OpenTofu checks report them as failures).
run "portable_staging_is_valid" {
  command = plan
  assert {
    condition     = output.environment.synthetic_data_only && output.environment.residency == "local"
    error_message = "portable staging must be local and synthetic"
  }
  assert {
    condition     = output.stores.malware_scanning.fail_closed
    error_message = "scanning must fail closed"
  }
  assert {
    condition     = length(output.services) == 5
    error_message = "web, core-api, worker, ai-service and keycloak"
  }
}

run "hosted_environment_outside_the_kingdom_is_refused" {
  command = plan
  module {
    source = "../../modules/environment"
  }
  variables {
    name                = "production"
    release             = "r1"
    residency           = "local"
    synthetic_data_only = false
    recovery            = { rpo_hours = 1, rto_hours = 8 }
    kms_managed_keys    = true
  }
  expect_failures = [check.rules]
}

run "production_without_recovery_objectives_is_refused" {
  command = plan
  module {
    source = "../../modules/environment"
  }
  variables {
    name                = "production"
    release             = "r1"
    residency           = "sa"
    synthetic_data_only = false
    kms_managed_keys    = true
  }
  expect_failures = [check.rules]
}

run "staging_with_real_data_is_refused" {
  command = plan
  module {
    source = "../../modules/environment"
  }
  variables {
    name                = "staging"
    release             = "r1"
    residency           = "sa"
    synthetic_data_only = false
    kms_managed_keys    = true
  }
  expect_failures = [check.rules]
}

run "hosted_production_meeting_the_rules_plans" {
  command = plan
  module {
    source = "../../modules/environment"
  }
  variables {
    name                = "production"
    release             = "r1"
    residency           = "sa"
    synthetic_data_only = false
    recovery            = { rpo_hours = 1, rto_hours = 8 }
    kms_managed_keys    = true
  }
}
