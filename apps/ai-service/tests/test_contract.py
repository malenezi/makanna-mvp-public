"""T-05-01 contract tests: the running AI service conforms to packages/contracts/openapi/ai.yaml.

Schemathesis generates requests from the contract (valid and invalid) and checks every response
against it: status codes declared, bodies and content types matching the schemas, no server errors.
The service signature is added by a test-only ASGI wrapper so generated requests reach the handlers;
signature checks themselves are covered in test_jobs.py and by the unsigned-request test below.
"""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from pathlib import Path
from typing import Any

import schemathesis
from fastapi import FastAPI
from fastapi.testclient import TestClient
from hypothesis import HealthCheck, settings
from schemathesis.checks import (
    content_type_conformance,
    negative_data_rejection,
    not_a_server_error,
    positive_data_acceptance,
    response_schema_conformance,
    status_code_conformance,
)

from makanna_ai.jobs.api import build_router
from makanna_ai.jobs.runner import JobRunner
from makanna_ai.jobs.store import InMemoryJobStore
from makanna_ai.security.signature import SIGNATURE_HEADER, sign_request

# Published synthetic test-vector key (not a credential).
VECTOR_KEY = "synthetic-test-secret-0123456789abcdef"
CONTRACT = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "openapi" / "ai.yaml"
CHECKS = (
    not_a_server_error,
    status_code_conformance,
    content_type_conformance,
    response_schema_conformance,
)


def build_app() -> FastAPI:
    """The real router and problem-details handler, wired as in main.py, with a known secret."""
    from starlette.exceptions import HTTPException

    from makanna_ai.main import problem_details

    app = FastAPI()
    store = InMemoryJobStore()
    app.include_router(build_router(store, JobRunner(store, None), VECTOR_KEY))
    app.add_exception_handler(HTTPException, problem_details)  # type: ignore[arg-type]

    @app.get("/health/live")
    def live() -> dict[str, str]:
        return {"status": "ok"}

    return app


class SignAll:
    """Test-only ASGI wrapper: swaps a generated signature for a valid one over the actual body.

    A request generated without the signature header (a negative case for the security scheme) is
    passed through unsigned, so the real check refuses it.
    """

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        chunks: list[bytes] = []
        more = True
        while more:
            message = await receive()
            chunks.append(message.get("body", b""))
            more = message.get("more_body", False)
        body = b"".join(chunks)
        name = SIGNATURE_HEADER.lower().encode()  # ASGI header names are lower-case
        if not any(k.lower() == name for k, _ in scope["headers"]):
            await self.app(scope, _replay(body), send)
            return
        signature = sign_request(VECTOR_KEY, scope["method"], scope["path"], body, int(time.time()))
        headers = [(k, v) for k, v in scope["headers"] if k.lower() != name]
        headers.append((name, signature.encode()))
        await self.app({**scope, "headers": headers}, _replay(body), send)


def _replay(body: bytes) -> Any:
    delivered = False

    async def receive() -> dict[str, Any]:
        nonlocal delivered
        if delivered:
            return {"type": "http.disconnect"}
        delivered = True
        return {"type": "http.request", "body": body, "more_body": False}

    return receive


schema = schemathesis.openapi.from_path(CONTRACT)
schema.app = SignAll(build_app())


@schema.parametrize()
@settings(max_examples=60, deadline=None, suppress_health_check=list(HealthCheck))
def test_every_operation_conforms_to_the_contract(case: schemathesis.Case) -> None:
    case.call_and_validate(checks=CHECKS)


@schema.parametrize()
@settings(max_examples=40, deadline=None, suppress_health_check=list(HealthCheck))
def test_invalid_requests_are_refused_and_valid_ones_accepted(case: schemathesis.Case) -> None:
    """Schema-violating cases must get 4xx; valid cases must not be refused as malformed.

    Positive cases cannot know the Idempotency-Key rule (it must equal body.jobId), so the generated
    key is aligned with the body before sending.
    """
    if case.operation.method.upper() == "POST" and isinstance(case.body, dict):
        job_id = case.body.get("jobId")
        if isinstance(job_id, str) and case.headers is not None and case.meta is not None:
            if case.meta.generation.mode.is_positive:
                case.headers["Idempotency-Key"] = job_id
    case.call_and_validate(checks=(*CHECKS, negative_data_rejection, positive_data_acceptance))


def test_accepted_job_and_polling_conform() -> None:
    """A well-formed submission is accepted (202) and can be polled; both match the schema."""
    job_id = str(uuid.uuid4())
    submit = schema["/v1/jobs/{type}"]["POST"].Case(
        path_parameters={"type": "embed_profile"},
        headers={"Idempotency-Key": job_id},
        body={"jobId": job_id, "payload": {"profileVersion": 1}},
        media_type="application/json",
    )
    signed = {SIGNATURE_HEADER: "placeholder"}  # replaced by the wrapper with a valid signature
    response = submit.call_and_validate(checks=CHECKS, headers=signed)
    assert response.status_code == 202
    poll = schema["/v1/jobs/{type}/{jobId}"]["GET"].Case(
        path_parameters={"type": "embed_profile", "jobId": job_id}
    )
    polled = poll.call_and_validate(checks=CHECKS, headers=signed)
    assert polled.status_code == 200
    assert polled.json()["jobId"] == job_id


def test_unsigned_requests_get_a_conforming_401() -> None:
    """Without the wrapper the real signature check applies: 401 as problem+json."""
    client = TestClient(build_app())
    job_id = str(uuid.uuid4())
    res = client.post(
        "/v1/jobs/process_cv",
        json={"jobId": job_id, "payload": {}},
        headers={"Idempotency-Key": job_id},
    )
    assert res.status_code == 401
    assert res.headers["content-type"].startswith("application/problem+json")
    assert set(res.json()) >= {"type", "title", "status"}
    forged = hmac.new(b"wrong-key", b"x", hashlib.sha256).hexdigest()
    res = client.get(
        f"/v1/jobs/process_cv/{job_id}",
        headers={SIGNATURE_HEADER: f"t={int(time.time())},v1={forged}"},
    )
    assert res.status_code == 401


def test_a_body_that_is_not_text_is_a_400_not_a_server_error() -> None:
    """Regression found by Schemathesis: undecodable bytes used to raise a 500."""
    client = TestClient(SignAll(build_app()))
    job_id = str(uuid.uuid4())
    res = client.post(
        "/v1/jobs/process_cv",
        content=b"\x00\x00\x00\x00\x00",
        headers={
            "Idempotency-Key": job_id,
            "Content-Type": "application/json",
            SIGNATURE_HEADER: "placeholder",
        },
    )
    assert res.status_code == 400
    assert res.headers["content-type"].startswith("application/problem+json")
