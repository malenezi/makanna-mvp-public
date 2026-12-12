"""T-05-01: signed job API, idempotency, runner and signed callback."""

from __future__ import annotations

import json
import time
import uuid

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from makanna_ai.jobs.api import build_router
from makanna_ai.jobs.callback import HttpCallbackSender, callback_path
from makanna_ai.jobs.model import Job, JobStatus, JobType
from makanna_ai.jobs.runner import HandlerOutput, JobRunner, StageError
from makanna_ai.jobs.store import InMemoryJobStore
from makanna_ai.security.signature import SIGNATURE_HEADER, sign_request, verify_request

# Published synthetic test-vector key (not a credential); the same value is in the core tests.
VECTOR_KEY = "synthetic-test-secret-0123456789abcdef"
SECRET = VECTOR_KEY
# Shared with apps/core-api/test/service-signature.test.ts: both sides must produce this value.
VECTOR = "t=1765432100,v1=403744b2be420f2bad568cfadb730530fa904394e2d0fa783355d5d63f9e1367"


def test_shared_vector_matches_core() -> None:
    body = b'{"jobId":"x"}'
    assert sign_request(SECRET, "POST", "/v1/jobs/process_cv", body, 1765432100) == VECTOR
    assert verify_request(SECRET, VECTOR, "POST", "/v1/jobs/process_cv", body, 1765432100)


def test_signature_refuses_tampering_replay_and_wrong_secret() -> None:
    body = b'{"jobId":"x"}'
    now = 1765432100
    path = "/v1/jobs/process_cv"
    assert not verify_request(SECRET, VECTOR, "POST", path, b'{"jobId":"y"}', now)
    assert not verify_request(SECRET, VECTOR, "POST", "/v1/jobs/match_vacancy", body, now)
    assert not verify_request(SECRET, VECTOR, "POST", path, body, now + 301)
    assert not verify_request(
        "another-secret-0123456789abcdef0123", VECTOR, "POST", path, body, now
    )
    assert not verify_request("", VECTOR, "POST", path, body, now)
    assert not verify_request(SECRET, None, "POST", path, body, now)
    assert not verify_request(SECRET, "t=abc,v1=00", "POST", path, body, now)


class RecordingSender:
    def __init__(self) -> None:
        self.sent: list[Job] = []

    def send(self, job: Job) -> bool:
        self.sent.append(job)
        return True


def make_client(
    sender: RecordingSender | None = None,
) -> tuple[TestClient, InMemoryJobStore, JobRunner]:
    store = InMemoryJobStore()
    runner = JobRunner(store, sender)
    app = FastAPI()
    app.include_router(build_router(store, runner, SECRET))
    return TestClient(app), store, runner


def post_job(
    client: TestClient, job_type: str, job_id: str, payload: dict[str, object]
) -> httpx.Response:
    path = f"/v1/jobs/{job_type}"
    body = json.dumps({"jobId": job_id, "payload": payload}).encode()
    return client.post(
        path,
        content=body,
        headers={
            "content-type": "application/json",
            "Idempotency-Key": job_id,
            SIGNATURE_HEADER: sign_request(SECRET, "POST", path, body),
        },
    )


def test_unsigned_or_badly_signed_requests_are_refused() -> None:
    client, _, _ = make_client()
    job_id = str(uuid.uuid4())
    body = json.dumps({"jobId": job_id, "payload": {}}).encode()
    res = client.post("/v1/jobs/process_cv", content=body, headers={"Idempotency-Key": job_id})
    assert res.status_code == 401
    stale = sign_request(SECRET, "POST", "/v1/jobs/process_cv", body, int(time.time()) - 600)
    res = client.post(
        "/v1/jobs/process_cv",
        content=body,
        headers={"Idempotency-Key": job_id, SIGNATURE_HEADER: stale},
    )
    assert res.status_code == 401


def test_submit_is_idempotent_and_runs_once() -> None:
    sender = RecordingSender()
    client, store, runner = make_client(sender)
    calls: list[dict[str, object]] = []

    def handler(payload: dict[str, object]) -> HandlerOutput:
        calls.append(payload)
        return HandlerOutput(result={"skills": []}, versions={"extractor": "lexical-v0"})

    runner.register(JobType.PROCESS_CV, handler)
    job_id = str(uuid.uuid4())
    first = post_job(client, "process_cv", job_id, {"documentId": "d-1"})
    assert first.status_code == 202
    again = post_job(client, "process_cv", job_id, {"documentId": "d-1"})
    assert again.status_code == 202
    assert len(calls) == 1
    job = store.get(job_id)
    assert job is not None and job.status is JobStatus.SUCCEEDED
    assert [j.job_id for j in sender.sent] == [job_id]
    assert sender.sent[0].result_body() == {
        "jobId": job_id,
        "type": "process_cv",
        "status": "succeeded",
        "versions": {"extractor": "lexical-v0"},
        "result": {"skills": []},
    }


def test_same_job_id_with_another_body_is_a_conflict() -> None:
    client, _, _ = make_client()
    job_id = str(uuid.uuid4())
    assert post_job(client, "process_cv", job_id, {"documentId": "d-1"}).status_code == 202
    assert post_job(client, "process_cv", job_id, {"documentId": "d-2"}).status_code == 409


def test_malformed_requests() -> None:
    client, _, _ = make_client()
    job_id = str(uuid.uuid4())
    assert post_job(client, "unknown_type", job_id, {}).status_code == 404
    assert post_job(client, "process_cv", "not-a-uuid", {}).status_code == 400
    path = "/v1/jobs/process_cv"
    body = json.dumps({"jobId": job_id, "payload": {}}).encode()
    res = client.post(
        path,
        content=body,
        headers={
            "Idempotency-Key": str(uuid.uuid4()),
            SIGNATURE_HEADER: sign_request(SECRET, "POST", path, body),
        },
    )
    assert res.status_code == 400


def test_missing_handler_and_stage_errors_fail_with_codes() -> None:
    sender = RecordingSender()
    client, store, runner = make_client(sender)
    no_handler = str(uuid.uuid4())
    post_job(client, "match_vacancy", no_handler, {"vacancyId": "v-1"})
    job = store.get(no_handler)
    assert job is not None and job.error_code == "NO_HANDLER"

    def refuses(_: dict[str, object]) -> HandlerOutput:
        raise StageError("CONSENT_WITHDRAWN")

    runner.register(JobType.PROCESS_CV, refuses)
    refused = str(uuid.uuid4())
    post_job(client, "process_cv", refused, {"documentId": "d-9"})
    job = store.get(refused)
    assert job is not None and job.status is JobStatus.FAILED
    assert sender.sent[-1].result_body()["errorCode"] == "CONSENT_WITHDRAWN"


def test_polling_fallback_needs_a_signature() -> None:
    client, _, _ = make_client()
    job_id = str(uuid.uuid4())
    post_job(client, "embed_profile", job_id, {"userId": "u-1"})
    path = f"/v1/jobs/embed_profile/{job_id}"
    assert client.get(path).status_code == 401
    res = client.get(path, headers={SIGNATURE_HEADER: sign_request(SECRET, "GET", path, b"")})
    assert res.status_code == 200
    assert res.json()["status"] == "failed"  # no handler registered yet


def test_callback_is_signed_over_the_exact_body() -> None:
    seen: dict[str, object] = {}

    def transport(request: httpx.Request) -> httpx.Response:
        seen["path"] = request.url.path
        seen["ok"] = verify_request(
            SECRET,
            request.headers.get(SIGNATURE_HEADER),
            "POST",
            request.url.path,
            request.content,
        )
        return httpx.Response(200, json={"repeated": False})

    sender = HttpCallbackSender(
        "http://core.invalid", SECRET, httpx.Client(transport=httpx.MockTransport(transport))
    )
    job = Job(job_id=str(uuid.uuid4()), type=JobType.EMBED_VACANCY, payload={}, request_hash="h")
    job.status, job.result, job.versions = JobStatus.SUCCEEDED, {"vectors": 1}, {"embedding": "e"}
    assert sender.send(job) is True
    assert seen == {"path": callback_path(job.job_id), "ok": True}
