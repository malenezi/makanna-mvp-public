#!/usr/bin/env bash
# Checks the OpenTofu code without provisioning anything (T-11-06): format, validate every module and
# root, run the contract tests, and confirm that infra/staging/compose.yaml implements the services
# and settings the portable-staging root declares. Needs `tofu`, `docker compose` and `jq`.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export TF_DATA_DIR="${TF_DATA_DIR:-$(mktemp -d)}"
tofu fmt -check -recursive "$HERE"
for dir in "$HERE"/modules/* "$HERE"/envs/*; do
  rm -rf "$TF_DATA_DIR"
  (cd "$dir" && tofu init -backend=false -input=false >/dev/null && tofu validate -no-color)
done
cd "$HERE/envs/portable-staging"
rm -rf "$TF_DATA_DIR" && tofu init -backend=false -input=false >/dev/null
tofu test -no-color
plan="$(mktemp)"
tofu plan -input=false -no-color -out="$plan" >/dev/null
declared="$(tofu show -json "$plan" | jq -c '.planned_values.outputs.services.value')"
rm -f "$plan"
# Placeholder values only to render the compose file; nothing is started.
compose="$(env MAKANNA_RELEASE=check MAKANNA_STAGING_OUTBOX=/tmp MAKANNA_MODELS_DIR=/tmp \
  POSTGRES_OWNER_PASSWORD=x APP_DB_PASSWORD=x KEYCLOAK_ADMIN_PASSWORD=x KEYCLOAK_DB_PASSWORD=x \
  AI_SERVICE_SECRET=x FIELD_ENCRYPTION_KEY=x STORAGE_UPLOAD_SECRET=x SESSION_SECRET=x KEYCLOAK_CLIENT_SECRET=x \
  docker compose -f "$HERE/../staging/compose.yaml" config --format json)"
missing="$(jq -n --argjson d "$declared" --argjson c "$compose" '
  [ $d | to_entries[] | .key as $svc | .value as $v
    | ($c.services[$svc] // null) as $impl
    | if $impl == null then "\($svc): service missing"
      else ( ($v.secrets + $v.settings)[] | . as $k | select(($impl.environment // {}) | has($k) | not) | "\($svc): \($k) not set" ),
           ( select(($impl.image | sub(":check$"; "")) != ($v.image | sub(":[^:]+$"; ""))) | "\($svc): image differs" )
      end ]')"
if [[ "$(jq length <<<"$missing")" != 0 ]]; then
  echo "compose.yaml does not implement the declared services:"; jq -r '.[]' <<<"$missing"; exit 1
fi
echo "compose.yaml implements the $(jq length <<<"$declared") declared services"
