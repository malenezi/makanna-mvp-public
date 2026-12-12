#!/usr/bin/env bash
# Smoke tests for portable staging: every service answers, the AI service is ready with a trusted
# scanner and its models, the web app renders Arabic right-to-left on first byte, the API refuses an
# anonymous call with a problem document, and the running release is the one deployed.
set -uo pipefail
WEB="http://127.0.0.1:${WEB_PORT:-3000}"; CORE="http://127.0.0.1:${CORE_PORT:-3001}"
AI="http://127.0.0.1:${AI_PORT:-8000}"; KC="http://127.0.0.1:${KEYCLOAK_PORT:-8080}"
fail=0
check() { if eval "$2" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }
check "keycloak realm"            "curl -sf $KC/realms/makanna/.well-known/openid-configuration"
check "core live"                 "curl -sf $CORE/health/live"
check "core ready"                "curl -sf $CORE/health/ready"
check "core refuses anonymous"    "curl -s -o /dev/null -w '%{http_code} %{content_type}' $CORE/api/v1/me | grep -q '^401 application/problem+json'"
check "ai ready (scanner, models)" "curl -sf $AI/health/ready"
check "ai scanner trust"          "curl -s $AI/health/ready | jq -e '.checks.scanner.trust == \"production\"'"
check "web ar rtl first byte"     "curl -sf $WEB/ar | grep -q '<html lang=\"ar\" dir=\"rtl\"'"
check "web en ltr first byte"     "curl -sf $WEB/en | grep -q '<html lang=\"en\" dir=\"ltr\"'"
check "web security headers"      "curl -sI $WEB/ar | grep -qi '^content-security-policy:'"
check "audit chain intact"        "docker compose -p makanna-staging exec -T core-api node dist/modules/audit/verify-cli.js | jq -e '.ok'"
if [[ -n "${MAKANNA_RELEASE:-}" ]]; then
  check "running images are $MAKANNA_RELEASE" \
    "! docker compose -p makanna-staging ps --format '{{.Image}}' | grep '^makanna/' | grep -v ':$MAKANNA_RELEASE\$'"
fi
exit $fail
