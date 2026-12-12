"""Runs a job with its registered handler and reports the result (T-05-01).

Handlers are pure stage functions (ingestion, extraction, embeddings, matching) registered by type
in later tasks. A handler returns structured output and the versions that produced it; it never
returns CV text or identifiers. A job type without a handler fails with ``NO_HANDLER``, so
nothing is silently skipped.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any

from makanna_ai.gateway.gateway import GatewayRefusal, ModelCall, job_calls
from makanna_ai.jobs.callback import CallbackSender
from makanna_ai.jobs.model import CallbackState, Job, JobStatus, JobType
from makanna_ai.jobs.store import JobStore
from makanna_ai.masking import MaskingError

log = logging.getLogger("makanna_ai.jobs")


@dataclass(frozen=True)
class HandlerOutput:
    result: dict[str, Any]
    versions: dict[str, str]


class StageError(Exception):
    """A handler's controlled failure with a stable code (for example ``CONSENT_WITHDRAWN``)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


Handler = Callable[[dict[str, Any]], HandlerOutput]

# The id of the job being run, for handlers that call core about their own job (signed calls name
# the job, and core checks the job before it releases input or accepts artifacts).
current_job_id: ContextVar[str | None] = ContextVar("current_job_id", default=None)


class JobRunner:
    def __init__(self, store: JobStore, sender: CallbackSender | None) -> None:
        self._store = store
        self._sender = sender
        self._handlers: dict[JobType, Handler] = {}

    def register(self, job_type: JobType, handler: Handler) -> None:
        self._handlers[job_type] = handler

    def run(self, job_id: str) -> Job | None:
        job = self._store.get(job_id)
        if job is None or job.status is not JobStatus.QUEUED:
            return job
        job.status = JobStatus.RUNNING
        self._store.save(job)
        handler = self._handlers.get(job.type)
        calls: list[ModelCall] = []
        token = job_calls.set(calls)
        id_token = current_job_id.set(job.job_id)
        try:
            if handler is None:
                raise StageError("NO_HANDLER")
            out = handler(job.payload)
            job.result, job.versions, job.status = out.result, out.versions, JobStatus.SUCCEEDED
        except StageError as e:
            job.status, job.error_code = JobStatus.FAILED, e.code
        except GatewayRefusal as e:
            job.status, job.error_code = JobStatus.FAILED, e.code
        except MaskingError:
            job.status, job.error_code = JobStatus.FAILED, "MASKING_FAILED"
        except Exception as e:  # noqa: BLE001
            # The message or traceback may contain input text: log the exception type only.
            log.error(
                "job failed",
                extra={"job_id": job.job_id, "type": job.type.value, "error": type(e).__name__},
            )
            job.status, job.error_code = JobStatus.FAILED, "INTERNAL_ERROR"
        finally:
            job_calls.reset(token)
            current_job_id.reset(id_token)
        job.versions = {**(job.versions or {"service": "makanna-ai-0.0.0"}), **_call_tags(calls)}
        self._store.save(job)
        if self._sender is not None:
            job.callback = (
                CallbackState.DELIVERED if self._sender.send(job) else CallbackState.FAILED
            )
            self._store.save(job)
        return job


def _call_tags(calls: list[ModelCall]) -> dict[str, str]:
    """Model requests and refusals of one job, as version strings core stores in its audit entry.

    Only versions, counts and refusal codes: never text, hashes of text or identifiers.
    """
    if not calls:
        return {}
    tags: dict[str, str] = {
        "modelCalls": str(sum(c.outcome == "ok" for c in calls)),
        "modelRefusals": str(sum(c.outcome != "ok" for c in calls)),
        "maskingVersion": calls[-1].masking_version,
    }
    for c in calls:
        key = f"model.{c.purpose}"[:60]
        tags[key] = f"{c.provider}/{c.model}@{c.model_version};prompt={c.prompt_version}"[:120]
    refusals = sorted({c.outcome.removeprefix("refused:") for c in calls if c.outcome != "ok"})
    if refusals:
        tags["modelRefusalCodes"] = ",".join(refusals)[:120]
    return tags
