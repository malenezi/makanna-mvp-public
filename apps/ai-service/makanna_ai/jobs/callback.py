"""Signed result callback to core-api (T-05-01)."""

from __future__ import annotations

import json
from typing import Protocol

import httpx

from makanna_ai.jobs.model import Job
from makanna_ai.security.signature import SIGNATURE_HEADER, sign_request


class CallbackSender(Protocol):
    def send(self, job: Job) -> bool: ...


def callback_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/result"


class HttpCallbackSender:
    """Posts the result with a service signature. Returns True when core acknowledged it (200)."""

    def __init__(self, base_url: str, secret: str, client: httpx.Client | None = None) -> None:
        self._base = base_url.rstrip("/")
        self._secret = secret
        self._client = client or httpx.Client(timeout=10.0)

    def send(self, job: Job) -> bool:
        path = callback_path(job.job_id)
        body = json.dumps(job.result_body(), separators=(",", ":"), ensure_ascii=False).encode()
        headers = {
            "content-type": "application/json",
            SIGNATURE_HEADER: sign_request(self._secret, "POST", path, body),
        }
        try:
            res = self._client.post(self._base + path, content=body, headers=headers)
        except httpx.HTTPError:
            return False
        return res.status_code == 200
