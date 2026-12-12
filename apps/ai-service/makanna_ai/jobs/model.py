"""Job model (T-05-01). Core owns the job id; this service only runs the job and reports back."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any


class JobType(StrEnum):
    PROCESS_CV = "process_cv"
    EXTRACT_VACANCY = "extract_vacancy"
    EMBED_PROFILE = "embed_profile"
    EMBED_VACANCY = "embed_vacancy"
    EMBED_SKILLS = "embed_skills"
    MATCH_VACANCY = "match_vacancy"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class CallbackState(StrEnum):
    PENDING = "pending"
    DELIVERED = "delivered"
    FAILED = "failed"


def payload_hash(payload: dict[str, Any]) -> str:
    """Canonical payload hash: tells a repeat from a conflicting reuse of a job id."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode()).hexdigest()


@dataclass
class Job:
    job_id: str
    type: JobType
    payload: dict[str, Any]
    request_hash: str
    status: JobStatus = JobStatus.QUEUED
    result: dict[str, Any] | None = None
    error_code: str | None = None
    versions: dict[str, str] = field(default_factory=dict)
    callback: CallbackState = CallbackState.PENDING
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def view(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "jobId": self.job_id,
            "type": self.type.value,
            "status": self.status.value,
            "callback": self.callback.value,
        }
        if self.error_code:
            out["errorCode"] = self.error_code
        return out

    def result_body(self) -> dict[str, Any]:
        """The callback body core expects (core.yaml AiJobResult)."""
        body: dict[str, Any] = {
            "jobId": self.job_id,
            "type": self.type.value,
            "status": self.status.value,
            "versions": self.versions,
        }
        if self.status is JobStatus.SUCCEEDED:
            body["result"] = self.result or {}
        else:
            body["errorCode"] = self.error_code or "JOB_FAILED"
        return body
