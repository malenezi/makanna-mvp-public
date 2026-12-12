"""Signed service-to-service requests between core-api and the AI service (T-05-01, doc 04 §6).

Header ``X-Makanna-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256>`` over
``METHOD\\nPATH\\nT\\nSHA256(body)``. A stale or future timestamp is refused (replay
window). The same scheme lives in ``apps/core-api/src/common/security/service-signature.ts``;
both test suites check one shared vector.
"""

from __future__ import annotations

import hashlib
import hmac
import time

SIGNATURE_HEADER = "X-Makanna-Signature"
REPLAY_WINDOW_SECONDS = 300


def _mac(secret: str, method: str, path: str, t: int, body: bytes) -> str:
    base = f"{method.upper()}\n{path}\n{t}\n{hashlib.sha256(body).hexdigest()}"
    return hmac.new(secret.encode(), base.encode(), hashlib.sha256).hexdigest()


def sign_request(secret: str, method: str, path: str, body: bytes, now: int | None = None) -> str:
    t = int(time.time()) if now is None else now
    return f"t={t},v1={_mac(secret, method, path, t, body)}"


def verify_request(
    secret: str,
    header: str | None,
    method: str,
    path: str,
    body: bytes,
    now: int | None = None,
) -> bool:
    if not secret or not header or len(header) > 200:
        return False
    parts: dict[str, str] = {}
    for item in header.split(","):
        key, _, value = item.partition("=")
        parts[key.strip()] = value.strip()
    try:
        t = int(parts.get("t", ""))
    except ValueError:
        return False
    current = int(time.time()) if now is None else now
    if abs(current - t) > REPLAY_WINDOW_SECONDS:
        return False
    given = parts.get("v1", "")
    if len(given) != 64:
        return False
    return hmac.compare_digest(_mac(secret, method, path, t, body), given)
