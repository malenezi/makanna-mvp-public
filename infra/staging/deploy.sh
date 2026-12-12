#!/usr/bin/env bash
# Deploys one release to portable staging (T-11-07). Usage:
#   infra/staging/deploy.sh <release> <artifacts-dir>
# <artifacts-dir> holds one image archive per app (web.tar, core-api.tar, ai-service.tar, keycloak.tar)
# and its signature bundle (<app>.tar.bundle). Every archive is verified before it is loaded; an unsigned
# or altered archive stops the deployment (fail closed). After the stack is up, smoke tests run; if they
# fail, the previous release is restored automatically.
#
# Environment:
#   MAKANNA_STAGING_HOME  state directory outside the repository (default ~/.makanna-staging): secrets,
#                         release history and the verified artifacts of the last two releases
#   MAKANNA_MODELS_DIR    directory with ner/ and bge-m3/ model files (verified by the AI service at start)
#   MAKANNA_VERIFY        cosign-keyless (default; GitHub OIDC identity of the CD workflow on main) or
#                         cosign-key (MAKANNA_COSIGN_PUBKEY, for a host without GitHub identity)
#   MAKANNA_SIGNER_IDENTITY  regular expression for the keyless certificate identity (default: CD on main)
set -euo pipefail

RELEASE="${1:?usage: deploy.sh <release> <artifacts-dir>}"
ARTIFACTS="${2:?usage: deploy.sh <release> <artifacts-dir>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
STATE="${MAKANNA_STAGING_HOME:-$HOME/.makanna-staging}"
VERIFY="${MAKANNA_VERIFY:-cosign-keyless}"
IDENTITY="${MAKANNA_SIGNER_IDENTITY:-^https://github\.com/malenezi/makanna-mvp/\.github/workflows/cd\.yml@refs/heads/main$}"
APPS=(keycloak core-api ai-service web)
: "${MAKANNA_MODELS_DIR:?set MAKANNA_MODELS_DIR}"

[[ "$RELEASE" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "invalid release name" >&2; exit 2; }
mkdir -p "$STATE/releases" "$STATE/outbox"
chmod 700 "$STATE"
log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" | tee -a "$STATE/deploy.log"; }

# 1. Verify and load the images (fail closed).
verify() {
  local file="$1"
  [[ -s "$file" && -s "$file.bundle" ]] || { log "REFUSED $RELEASE: missing archive or signature for $(basename "$file")"; return 1; }
  case "$VERIFY" in
    cosign-keyless)
      cosign verify-blob --bundle "$file.bundle" \
        --certificate-identity-regexp "$IDENTITY" \
        --certificate-oidc-issuer https://token.actions.githubusercontent.com "$file" >/dev/null 2>&1 ;;
    cosign-key)
      : "${MAKANNA_COSIGN_PUBKEY:?set MAKANNA_COSIGN_PUBKEY for cosign-key}"
      cosign verify-blob --key "$MAKANNA_COSIGN_PUBKEY" --bundle "$file.bundle" --insecure-ignore-tlog=true \
        "$file" >/dev/null 2>&1 ;;
    *) log "REFUSED $RELEASE: unknown verification mode"; return 1 ;;
  esac || { log "REFUSED $RELEASE: signature check failed for $(basename "$file")"; return 1; }
}
DEST="$STATE/releases/$RELEASE"
copied=no
if [[ "$(cd "$ARTIFACTS" && pwd)" != "$DEST" ]]; then
  mkdir -p "$DEST" && copied=yes
  for app in "${APPS[@]}"; do cp "$ARTIFACTS/$app.tar" "$ARTIFACTS/$app.tar.bundle" "$DEST/" 2>/dev/null || true; done
fi
for app in "${APPS[@]}"; do
  # A refused release leaves nothing behind in the release store.
  verify "$DEST/$app.tar" || { [[ "$copied" == yes ]] && rm -rf "$DEST"; exit 1; }
done
for app in "${APPS[@]}"; do
  loaded="$(docker load -i "$DEST/$app.tar" | sed -n 's/^Loaded image: //p' | head -1)"
  [[ "$loaded" == "makanna/$app:$RELEASE" ]] || { log "REFUSED $RELEASE: archive $app.tar holds '$loaded'"; exit 1; }
done
log "VERIFIED $RELEASE ($VERIFY): ${APPS[*]}"

# 2. Per-host secrets, generated once and kept outside the repository.
SECRETS="$STATE/secrets.env"
if [[ ! -s "$SECRETS" ]]; then
  umask 077
  {
    echo "POSTGRES_OWNER_PASSWORD=$(openssl rand -hex 24)"
    echo "APP_DB_PASSWORD=$(openssl rand -hex 24)"
    echo "KEYCLOAK_ADMIN_PASSWORD=$(openssl rand -hex 24)"
    echo "KEYCLOAK_DB_PASSWORD=$(openssl rand -hex 24)"
    echo "AI_SERVICE_SECRET=$(openssl rand -hex 32)"
    echo "FIELD_ENCRYPTION_KEY=$(openssl rand -base64 32)"
    echo "STORAGE_UPLOAD_SECRET=$(openssl rand -hex 32)"
    echo "SESSION_SECRET=$(openssl rand -hex 32)"
  } > "$SECRETS"
fi
# Per-host secrets file, created above.
set -a
# shellcheck source=/dev/null
source "$SECRETS"
set +a
export MAKANNA_RELEASE="$RELEASE" MAKANNA_STAGING_OUTBOX="$STATE/outbox" MAKANNA_MODELS_DIR
chmod 777 "$STATE/outbox" # written by the container's unprivileged user; synthetic messages only
COMPOSE=(docker compose -f "$HERE/compose.yaml" -p makanna-staging)
# Automated journeys only: the OTP sink and a loopback database port (synthetic data, see the overlay).
[[ "${MAKANNA_STAGING_E2E:-}" == 1 ]] && COMPOSE+=(-f "$HERE/compose.e2e.yaml")

# 3. Platform services, the app database role and the Keycloak service-client secret.
"${COMPOSE[@]}" up -d --wait postgres valkey clamav
"${COMPOSE[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U makanna_owner -d makanna -q \
  -v pw="$APP_DB_PASSWORD" -v kcpw="$KEYCLOAK_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE makanna_app LOGIN PASSWORD %L', :'pw') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'makanna_app') \gexec
SELECT format('ALTER ROLE makanna_app PASSWORD %L', :'pw') \gexec
SELECT format('CREATE ROLE keycloak LOGIN PASSWORD %L', :'kcpw') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'keycloak') \gexec
SELECT format('ALTER ROLE keycloak PASSWORD %L', :'kcpw') \gexec
SELECT 'CREATE DATABASE keycloak OWNER keycloak' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'keycloak') \gexec
SQL
"${COMPOSE[@]}" up -d --wait keycloak
KC="http://127.0.0.1:${KEYCLOAK_PORT:-8080}"
AT="$(curl -sf -d grant_type=password -d client_id=admin-cli -d username=admin \
  --data-urlencode "password=$KEYCLOAK_ADMIN_PASSWORD" "$KC/realms/master/protocol/openid-connect/token" | jq -r .access_token)"
CID="$(curl -sf -H "Authorization: Bearer $AT" "$KC/admin/realms/makanna/clients?clientId=makanna-core" | jq -r '.[0].id')"
KEYCLOAK_CLIENT_SECRET="$(curl -sf -H "Authorization: Bearer $AT" "$KC/admin/realms/makanna/clients/$CID/client-secret" | jq -r .value)"
export KEYCLOAK_CLIENT_SECRET

# 4. Migrations, grants, then the release.
"${COMPOSE[@]}" run --rm migrate
"${COMPOSE[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U makanna_owner -d makanna -q \
  -c 'GRANT app_rw, app_audit_writer TO makanna_app'
# 5. Start the application and run the smoke tests; restore the previous release when either fails.
CURRENT="$(cat "$STATE/current" 2>/dev/null || true)"
if ! "${COMPOSE[@]}" up -d --wait --wait-timeout 300 --remove-orphans core-api worker ai-service web; then
  log "START FAILED $RELEASE"
  started=no
else
  log "DEPLOYED $RELEASE"
  started=yes
fi
if [[ "$started" == no ]] || ! MAKANNA_RELEASE="$RELEASE" "$HERE/smoke.sh"; then
  [[ "$started" == yes ]] && log "SMOKE FAILED $RELEASE"
  if [[ -n "$CURRENT" && "$CURRENT" != "$RELEASE" && -z "${MAKANNA_NO_AUTO_ROLLBACK:-}" ]]; then
    log "AUTO ROLLBACK to $CURRENT"
    MAKANNA_NO_AUTO_ROLLBACK=1 "$0" "$CURRENT" "$STATE/releases/$CURRENT" || true
  fi
  exit 1
fi
if [[ "$CURRENT" != "$RELEASE" ]]; then
  [[ -n "$CURRENT" ]] && echo "$CURRENT" > "$STATE/previous"
  echo "$RELEASE" > "$STATE/current"
fi
log "LIVE $RELEASE (previous: $(cat "$STATE/previous" 2>/dev/null || echo none))"

# Keep the verified artifacts of the current and previous release only.
for d in "$STATE"/releases/*/; do
  r="$(basename "$d")"
  [[ "$r" == "$(cat "$STATE/current")" || "$r" == "$(cat "$STATE/previous" 2>/dev/null)" ]] || rm -rf "$d"
done
