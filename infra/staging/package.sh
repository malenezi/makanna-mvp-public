#!/usr/bin/env bash
# Package a release for portable staging: save each image makanna/<app>:<release> to <out>/<app>.tar
# and sign the archive with cosign. Signing mode:
#   MAKANNA_SIGN=cosign-keyless  (CD: GitHub OIDC identity, needs `id-token: write`)
#   MAKANNA_SIGN=cosign-key      (local: MAKANNA_COSIGN_KEY=<path>, COSIGN_PASSWORD in the environment)
set -euo pipefail
release="${1:?usage: package.sh <release> <out-dir>}"
out="${2:?usage: package.sh <release> <out-dir>}"
mode="${MAKANNA_SIGN:-cosign-keyless}"
apps=(keycloak core-api ai-service web)
mkdir -p "$out"
for app in "${apps[@]}"; do
  image="makanna/${app}:${release}"
  docker image inspect "$image" >/dev/null
  docker save "$image" -o "$out/${app}.tar"
  case "$mode" in
    cosign-keyless) cosign sign-blob --yes --bundle "$out/${app}.tar.bundle" "$out/${app}.tar" >/dev/null ;;
    cosign-key) cosign sign-blob --yes --key "${MAKANNA_COSIGN_KEY:?}" --tlog-upload=false \
        --bundle "$out/${app}.tar.bundle" "$out/${app}.tar" >/dev/null ;;
    *) echo "unknown MAKANNA_SIGN=$mode" >&2; exit 2 ;;
  esac
  echo "packaged $image"
done
