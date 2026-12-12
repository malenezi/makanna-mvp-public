"""Job store. v0 keeps jobs in memory; a queue-backed store (Valkey, ADR-007) replaces it
behind the same protocol without changing the API."""

from __future__ import annotations

import threading
from typing import Protocol

from makanna_ai.jobs.model import Job


class JobConflictError(Exception):
    """The job id was already used with a different payload."""


class JobStore(Protocol):
    def submit(self, job: Job) -> tuple[Job, bool]: ...
    def get(self, job_id: str) -> Job | None: ...
    def save(self, job: Job) -> None: ...


class InMemoryJobStore:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def submit(self, job: Job) -> tuple[Job, bool]:
        """Returns (job, created). A repeat with the same payload returns the existing job."""
        with self._lock:
            existing = self._jobs.get(job.job_id)
            if existing is None:
                self._jobs[job.job_id] = job
                return job, True
            if existing.type != job.type or existing.request_hash != job.request_hash:
                raise JobConflictError(job.job_id)
            return existing, False

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def save(self, job: Job) -> None:
        with self._lock:
            self._jobs[job.job_id] = job
