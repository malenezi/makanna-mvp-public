"""Internal job API (ai.yaml, T-05-01). Every request must carry a valid service signature."""

from __future__ import annotations

import json
import re
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from makanna_ai.jobs.model import Job, JobType, payload_hash
from makanna_ai.jobs.runner import JobRunner
from makanna_ai.jobs.store import JobConflictError, JobStore
from makanna_ai.security.signature import SIGNATURE_HEADER, verify_request

UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def build_router(store: JobStore, runner: JobRunner, secret: str) -> APIRouter:
    router = APIRouter(prefix="/v1/jobs")

    async def verified_body(request: Request) -> bytes:
        body = await request.body()
        if not verify_request(
            secret,
            request.headers.get(SIGNATURE_HEADER),
            request.method,
            request.url.path,
            body,
        ):
            raise HTTPException(status_code=401, detail="Service signature required")
        return body

    @router.post("/{job_type}", status_code=202)
    async def submit(
        job_type: str,
        request: Request,
        background: BackgroundTasks,
        idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
    ) -> JSONResponse:
        raw = await verified_body(request)
        try:
            kind = JobType(job_type)
        except ValueError:
            raise HTTPException(status_code=404, detail="Unknown job type") from None
        try:
            data: Any = json.loads(raw or b"null")
        except ValueError:  # invalid JSON or bytes that are not valid text (UnicodeDecodeError)
            raise HTTPException(status_code=400, detail="Body must be JSON") from None
        if (
            not isinstance(data, dict)
            or set(data) != {"jobId", "payload"}
            or not isinstance(data["jobId"], str)
            or not UUID.match(data["jobId"])
            or not isinstance(data["payload"], dict)
        ):
            raise HTTPException(status_code=400, detail="Body must be {jobId, payload}")
        if idempotency_key != data["jobId"]:
            raise HTTPException(status_code=400, detail="Idempotency-Key must equal jobId")
        job = Job(
            job_id=data["jobId"].lower(),
            type=kind,
            payload=data["payload"],
            request_hash=payload_hash(data["payload"]),
        )
        try:
            stored, created = store.submit(job)
        except JobConflictError:
            raise HTTPException(
                status_code=409, detail="Job id already used with another body"
            ) from None
        if created:
            background.add_task(runner.run, stored.job_id)
        return JSONResponse(status_code=202, content=stored.view())

    @router.get("/{job_type}/{job_id}")
    async def get(job_type: str, job_id: str, request: Request) -> dict[str, Any]:
        await verified_body(request)
        job = store.get(job_id.lower()) if UUID.match(job_id) else None
        if job is None or job.type.value != job_type:
            raise HTTPException(status_code=404, detail="Not found")
        return job.view()

    return router
